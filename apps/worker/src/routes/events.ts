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
  uploadDriveFile,
} from "../services/googleDrive";
import { encryptSecret, randomToken, sha256 } from "../utils/crypto";
import { AppError, cleanText } from "../utils/http";
import { extensionForMime, validateImage } from "../utils/files";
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
      rootFolderId = await createDriveFolder(
        accessToken,
        "Event Memories barcodim",
      );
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
      moderationEnabled: false,
      allowMultipleUpload: parsed.data.allowMultipleUpload,
      allowGuestCaptions: false,
      allowGuestNames: false,
      allowDownloads: parsed.data.allowDownloads,
      maxFileSizeMb: parsed.data.maxFileSizeMb,
      maxFilesPerUpload: parsed.data.maxFilesPerUpload,
      status: "active",
      photoCount: 0,
      approvedPhotoCount: 0,
      confirmBeforeUpload: parsed.data.confirmBeforeUpload,
      theme: {
        fontFamily: "system",
        // Prefer the new layout/palette system; only keep legacy
        // backgroundStyle when the client didn't pick a palette (avoids
        // the old "glass" → blue ios-glass fallback overriding a choice).
        ...(parsed.data.layout || parsed.data.palette
          ? {}
          : {
              backgroundStyle: parsed.data.backgroundStyle ?? "glass",
            }),
        ...(parsed.data.primaryColor
          ? { primaryColor: parsed.data.primaryColor }
          : {}),
        ...(parsed.data.layout ? { layout: parsed.data.layout } : {}),
        ...(parsed.data.palette ? { palette: parsed.data.palette } : {}),
        ...(parsed.data.accentColor
          ? { accentColor: parsed.data.accentColor }
          : {}),
        ...(parsed.data.textColor ? { textColor: parsed.data.textColor } : {}),
        ...(parsed.data.surfaceColor
          ? { surfaceColor: parsed.data.surfaceColor }
          : {}),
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

eventRoutes.post("/:eventId/background", async (c) => {
  const event = await ownerEvent(c, c.req.param("eventId"));
  const form = await c.req.formData();
  const background = form.get("background");
  if (!(background instanceof File))
    throw new AppError(422, "MISSING_BACKGROUND", "לא צורפה תמונת רקע");
  const mime = await validateImage(background, 10 * 1024 * 1024);
  const { accessToken } = await driveAccess(c, event.ownerId);
  const fileName = `event-background-${crypto.randomUUID().slice(0, 8)}.${extensionForMime(mime)}`;
  let uploadedFileId: string | undefined;
  try {
    uploadedFileId = await uploadDriveFile(
      accessToken,
      background,
      fileName,
      event.driveFolderId,
    );
    const now = new Date().toISOString();
    await c
      .get("firestore")
      .upsert(
        `events/${event.id}`,
        { coverImageDriveFileId: uploadedFileId, updatedAt: now },
        ["coverImageDriveFileId", "updatedAt"],
      );
    if (
      event.coverImageDriveFileId &&
      event.coverImageDriveFileId !== uploadedFileId
    ) {
      try {
        await deleteDriveFile(accessToken, event.coverImageDriveFileId);
      } catch {
        /* the new background is already active; stale-file cleanup is best effort */
      }
    }
    return c.json({ hasBackgroundImage: true, updatedAt: now });
  } catch (error) {
    if (uploadedFileId) {
      try {
        await deleteDriveFile(accessToken, uploadedFileId);
      } catch {
        /* best-effort rollback */
      }
    }
    throw error;
  }
});

eventRoutes.delete("/:eventId/background", async (c) => {
  const event = await ownerEvent(c, c.req.param("eventId"));
  if (!event.coverImageDriveFileId) return c.body(null, 204);
  const { accessToken } = await driveAccess(c, event.ownerId);
  await deleteDriveFile(accessToken, event.coverImageDriveFileId);
  await c
    .get("firestore")
    .upsert(
      `events/${event.id}`,
      { coverImageDriveFileId: null, updatedAt: new Date().toISOString() },
      ["coverImageDriveFileId", "updatedAt"],
    );
  return c.body(null, 204);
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
  const themeKeys = [
    "primaryColor",
    "backgroundStyle",
    "layout",
    "palette",
    "accentColor",
    "textColor",
    "surfaceColor",
  ] as const;
  if (themeKeys.some((key) => parsed.data[key] !== undefined)) {
    const theme: Record<string, string> = { ...event.theme };
    for (const key of themeKeys) {
      const value = parsed.data[key];
      // null clears a stale custom color so a new palette can take effect
      if (value === null) delete theme[key];
      else if (value !== undefined) theme[key] = value;
      delete data[key];
    }
    // Once a modern palette is chosen, drop the legacy "glass" style so it
    // can't fall back to the blue ios-glass mapping on older clients.
    if (parsed.data.palette) delete theme.backgroundStyle;
    data.theme = theme;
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
  const shouldPublish = parsed.data.visible && photo.status !== "approved";
  if (shouldPublish) await c.get("firestore").adjustApprovedCount(event.id, 1);
  await c.get("firestore").upsert(
    `events/${event.id}/photos/${photo.id}`,
    {
      visible: parsed.data.visible,
      ...(shouldPublish ? { status: "approved" } : {}),
    },
    shouldPublish ? ["visible", "status"] : ["visible"],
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
