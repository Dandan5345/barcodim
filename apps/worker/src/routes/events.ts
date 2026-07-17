import { Hono } from "hono";
import type { AppEnvironment } from "../types/env";
import type { EventRecord, PhotoRecord } from "../types/models";
import { FREE_LIMITS } from "../types/models";
import {
  createEventSchema,
  updateEventSchema,
  updatePhotoSchema,
} from "../schemas/events";
import {
  createDriveFolder,
  deleteDriveFile,
  driveFolderUrl,
} from "../services/googleDrive";
import { encryptSecret, randomToken, sha256 } from "../utils/crypto";
import { AppError, cleanText } from "../utils/http";
import {
  driveAccess,
  eventToken,
  ownerEvent,
  ownerEventDto,
  publicUrl,
} from "./helpers";

export const eventRoutes = new Hono<AppEnvironment>();

eventRoutes.post("/", async (c) => {
  const parsed = createEventSchema.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success)
    throw new AppError(
      422,
      "INVALID_EVENT",
      parsed.error.issues[0]?.message ?? "פרטי האירוע אינם תקינים",
    );
  const uid = c.get("authUser").uid;
  const existing = await c
    .get("firestore")
    .queryRoot<EventRecord>(
      "events",
      "ownerId",
      uid,
      FREE_LIMITS.eventsPerUser + 1,
    );
  if (
    existing.filter((event) => event.status !== "archived").length >=
    FREE_LIMITS.eventsPerUser
  ) {
    throw new AppError(
      409,
      "FREE_EVENT_LIMIT",
      `ניתן ליצור עד ${FREE_LIMITS.eventsPerUser} אירועים פעילים`,
    );
  }
  const { accessToken, connection } = await driveAccess(c, uid);
  const eventId = crypto.randomUUID();
  const token = randomToken(32);
  const now = new Date().toISOString();
  let eventFolderId: string | undefined;
  try {
    let rootFolderId = connection.rootFolderId;
    if (!rootFolderId) {
      rootFolderId = await createDriveFolder(accessToken, "Event Memories");
      await c
        .get("firestore")
        .upsert(
          `privateGoogleConnections/${uid}`,
          { rootFolderId, updatedAt: now },
          ["rootFolderId", "updatedAt"],
        );
    }
    eventFolderId = await createDriveFolder(
      accessToken,
      cleanText(parsed.data.title, 100),
      rootFolderId,
    );
    const originalsFolderId = await createDriveFolder(
      accessToken,
      "originals",
      eventFolderId,
    );
    const thumbnailsFolderId = await createDriveFolder(
      accessToken,
      "thumbnails",
      eventFolderId,
    );
    const event: EventRecord = {
      id: eventId,
      ownerId: uid,
      title: cleanText(parsed.data.title, 100),
      ...(parsed.data.coupleNames
        ? { coupleNames: cleanText(parsed.data.coupleNames, 120) }
        : {}),
      eventType: parsed.data.eventType,
      slug: `event-${eventId.slice(0, 8)}`,
      publicTokenHash: await sha256(token),
      eventDate: parsed.data.eventDate,
      createdAt: now,
      updatedAt: now,
      driveFolderId: eventFolderId,
      originalsFolderId,
      thumbnailsFolderId,
      coverImageDriveFileId: null,
      uploadEnabled: true,
      galleryEnabled: true,
      moderationEnabled: parsed.data.moderationEnabled,
      allowMultipleUpload: parsed.data.allowMultipleUpload,
      allowGuestCaptions: parsed.data.allowGuestCaptions,
      allowGuestNames: parsed.data.allowGuestNames,
      allowDownloads: parsed.data.allowDownloads,
      maxFileSizeMb: parsed.data.maxFileSizeMb,
      maxFilesPerUpload: parsed.data.maxFilesPerUpload,
      status: "active",
      photoCount: 0,
      approvedPhotoCount: 0,
      theme: {
        primaryColor: parsed.data.primaryColor,
        backgroundStyle: "soft",
        fontFamily: "system",
      },
    };
    const encryptedToken = await encryptSecret(
      token,
      c.env.TOKEN_ENCRYPTION_KEY,
    );
    await c.get("firestore").set(`events/${eventId}`, { ...event });
    try {
      await c.get("firestore").set(`privateEventSecrets/${eventId}`, {
        ciphertext: encryptedToken.ciphertext,
        iv: encryptedToken.iv,
        ownerId: uid,
        createdAt: now,
      });
    } catch (error) {
      await c.get("firestore").delete(`events/${eventId}`);
      throw error;
    }
    return c.json(
      { event: ownerEventDto(event, publicUrl(c, event, token)) },
      201,
    );
  } catch (error) {
    if (eventFolderId) {
      try {
        await deleteDriveFile(accessToken, eventFolderId);
      } catch {
        /* best-effort rollback */
      }
    }
    throw error;
  }
});

eventRoutes.get("/", async (c) => {
  const events = await c
    .get("firestore")
    .queryRoot<EventRecord>("events", "ownerId", c.get("authUser").uid, 20);
  const safe = await Promise.all(
    events
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(async (event) =>
        ownerEventDto(
          event,
          publicUrl(c, event, await eventToken(c, event.id)),
        ),
      ),
  );
  return c.json({ events: safe });
});

eventRoutes.get("/:eventId", async (c) => {
  const event = await ownerEvent(c, c.req.param("eventId"));
  const token = await eventToken(c, event.id);
  return c.json({
    event: {
      ...ownerEventDto(event, publicUrl(c, event, token)),
      driveFolderUrl: driveFolderUrl(event.driveFolderId),
    },
  });
});

eventRoutes.patch("/:eventId", async (c) => {
  const event = await ownerEvent(c, c.req.param("eventId"));
  const parsed = updateEventSchema.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success)
    throw new AppError(422, "INVALID_EVENT_UPDATE", "העדכון אינו תקין");
  const data: Record<string, unknown> = {
    ...parsed.data,
    updatedAt: new Date().toISOString(),
  };
  if (parsed.data.primaryColor) {
    data.theme = { ...event.theme, primaryColor: parsed.data.primaryColor };
    delete data.primaryColor;
  }
  await c
    .get("firestore")
    .upsert(`events/${event.id}`, data, Object.keys(data));
  const updated = { ...event, ...data } as EventRecord;
  return c.json({
    event: ownerEventDto(
      updated,
      publicUrl(c, updated, await eventToken(c, event.id)),
    ),
  });
});

eventRoutes.delete("/:eventId", async (c) => {
  const event = await ownerEvent(c, c.req.param("eventId"));
  await c.get("firestore").upsert(
    `events/${event.id}`,
    {
      status: "archived",
      uploadEnabled: false,
      galleryEnabled: false,
      updatedAt: new Date().toISOString(),
    },
    ["status", "uploadEnabled", "galleryEnabled", "updatedAt"],
  );
  return c.json({ archived: true });
});

for (const action of ["close", "reopen"] as const) {
  eventRoutes.post(`/:eventId/${action}`, async (c) => {
    const event = await ownerEvent(c, c.req.param("eventId"));
    const open = action === "reopen";
    await c.get("firestore").upsert(
      `events/${event.id}`,
      {
        status: open ? "active" : "closed",
        uploadEnabled: open,
        updatedAt: new Date().toISOString(),
      },
      ["status", "uploadEnabled", "updatedAt"],
    );
    return c.json({ status: open ? "active" : "closed", uploadEnabled: open });
  });
}

eventRoutes.get("/:eventId/photos", async (c) => {
  const event = await ownerEvent(c, c.req.param("eventId"));
  const photos = await c
    .get("firestore")
    .list<PhotoRecord>(`events/${event.id}/photos`, 200, "uploadedAt desc");
  return c.json({
    photos: photos.map((photo) => ({
      id: photo.id,
      eventId: photo.eventId,
      originalFileName: photo.originalFileName,
      mimeType: photo.mimeType,
      sizeBytes: photo.sizeBytes,
      uploadedAt: photo.uploadedAt,
      uploadedByOwner: photo.uploadedByOwner,
      guestName: photo.guestName,
      caption: photo.caption,
      status: photo.status,
      visible: photo.visible,
    })),
  });
});

eventRoutes.patch("/:eventId/photos/:photoId", async (c) => {
  const event = await ownerEvent(c, c.req.param("eventId"));
  const parsed = updatePhotoSchema.safeParse(
    await c.req.json().catch(() => null),
  );
  if (!parsed.success)
    throw new AppError(422, "INVALID_PHOTO_UPDATE", "עדכון התמונה אינו תקין");
  const photo = await c
    .get("firestore")
    .get<PhotoRecord>(`events/${event.id}/photos/${c.req.param("photoId")}`);
  if (!photo) throw new AppError(404, "PHOTO_NOT_FOUND", "התמונה לא נמצאה");
  await c
    .get("firestore")
    .upsert(
      `events/${event.id}/photos/${photo.id}`,
      { visible: parsed.data.visible },
      ["visible"],
    );
  return c.json({ visible: parsed.data.visible });
});

for (const action of ["approve", "reject"] as const) {
  eventRoutes.post(`/:eventId/photos/:photoId/${action}`, async (c) => {
    const event = await ownerEvent(c, c.req.param("eventId"));
    const path = `events/${event.id}/photos/${c.req.param("photoId")}`;
    const photo = await c.get("firestore").get<PhotoRecord>(path);
    if (!photo) throw new AppError(404, "PHOTO_NOT_FOUND", "התמונה לא נמצאה");
    const approved = action === "approve";
    if ((photo.status === "approved") !== approved)
      await c.get("firestore").adjustApprovedCount(event.id, approved ? 1 : -1);
    await c
      .get("firestore")
      .upsert(
        path,
        { status: approved ? "approved" : "rejected", visible: approved },
        ["status", "visible"],
      );
    return c.json({
      status: approved ? "approved" : "rejected",
      visible: approved,
    });
  });
}

eventRoutes.delete("/:eventId/photos/:photoId", async (c) => {
  const event = await ownerEvent(c, c.req.param("eventId"));
  const photo = await c
    .get("firestore")
    .get<PhotoRecord>(`events/${event.id}/photos/${c.req.param("photoId")}`);
  if (!photo) throw new AppError(404, "PHOTO_NOT_FOUND", "התמונה לא נמצאה");
  const { accessToken } = await driveAccess(c, event.ownerId);
  await deleteDriveFile(accessToken, photo.driveFileId);
  if (photo.thumbnailDriveFileId)
    await deleteDriveFile(accessToken, photo.thumbnailDriveFileId);
  await c
    .get("firestore")
    .deletePhoto(event.id, photo.id, photo.status === "approved");
  return c.body(null, 204);
});
