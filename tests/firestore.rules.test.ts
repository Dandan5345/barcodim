import { afterAll, afterEach, beforeAll, describe, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  Timestamp,
} from "firebase/firestore";
import { readFileSync } from "node:fs";

let environment: RulesTestEnvironment;
const projectId = "demo-no-project";

beforeAll(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});
afterEach(async () => environment.clearFirestore());
afterAll(async () => environment.cleanup());

async function seed() {
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const now = Timestamp.now();
    await setDoc(doc(db, "users/owner"), {
      uid: "owner",
      email: "owner@example.com",
      displayName: "Owner",
      photoURL: null,
      createdAt: now,
      updatedAt: now,
      driveConnected: true,
    });
    await setDoc(doc(db, "users/other"), {
      uid: "other",
      email: null,
      displayName: null,
      photoURL: null,
      createdAt: now,
      updatedAt: now,
      driveConnected: false,
    });
    await setDoc(doc(db, "events/event-1"), {
      id: "event-1",
      ownerId: "owner",
      slug: "event-one",
      publicTokenHash: "hash",
      driveFolderId: "drive",
      originalsFolderId: "originals",
      thumbnailsFolderId: "thumbs",
      title: "Event",
      createdAt: now,
      updatedAt: now,
      uploadEnabled: true,
      galleryEnabled: true,
    });
    await setDoc(doc(db, "events/event-1/photos/photo-1"), {
      id: "photo-1",
      eventId: "event-1",
      driveFileId: "secret-drive-id",
      status: "approved",
    });
    await setDoc(doc(db, "privateGoogleConnections/owner"), {
      encryptedRefreshToken: "ciphertext",
    });
    await setDoc(doc(db, "privateEventSecrets/event-1"), {
      ciphertext: "ciphertext",
    });
  });
}

describe("Firestore security rules", () => {
  it("allows a user to read and safely update their own profile", async () => {
    await seed();
    const db = environment.authenticatedContext("owner").firestore();
    await assertSucceeds(getDoc(doc(db, "users/owner")));
    await assertSucceeds(
      updateDoc(doc(db, "users/owner"), {
        displayName: "Updated",
        updatedAt: Timestamp.now(),
      }),
    );
  });

  it("blocks another user profile", async () => {
    await seed();
    const db = environment.authenticatedContext("other").firestore();
    await assertFails(getDoc(doc(db, "users/owner")));
  });

  it("allows safe owner event changes but blocks ownerId changes", async () => {
    await seed();
    const db = environment.authenticatedContext("owner").firestore();
    await assertSucceeds(
      updateDoc(doc(db, "events/event-1"), {
        title: "New title",
        updatedAt: Timestamp.now(),
      }),
    );
    await assertFails(
      updateDoc(doc(db, "events/event-1"), {
        ownerId: "other",
        updatedAt: Timestamp.now(),
      }),
    );
  });

  it("blocks events and photos from non-owners", async () => {
    await seed();
    const db = environment.authenticatedContext("other").firestore();
    await assertFails(getDoc(doc(db, "events/event-1")));
    await assertFails(getDoc(doc(db, "events/event-1/photos/photo-1")));
    await assertFails(deleteDoc(doc(db, "events/event-1/photos/photo-1")));
  });

  it("blocks all client writes to photos and all access to private paths", async () => {
    await seed();
    const owner = environment.authenticatedContext("owner").firestore();
    const guest = environment.unauthenticatedContext().firestore();
    await assertFails(
      setDoc(doc(guest, "events/event-1/photos/new-photo"), {
        id: "new-photo",
      }),
    );
    await assertFails(
      updateDoc(doc(owner, "events/event-1/photos/photo-1"), {
        status: "rejected",
      }),
    );
    await assertFails(getDoc(doc(owner, "privateGoogleConnections/owner")));
    await assertFails(getDoc(doc(owner, "privateEventSecrets/event-1")));
    await assertFails(
      setDoc(doc(owner, "privateGoogleConnections/owner"), {
        encryptedRefreshToken: "stolen",
      }),
    );
  });
});
