import { Hono } from "hono";
import type { AppEnvironment } from "../types/env";
import type { PhotoRecord } from "../types/models";
import {
  fetchDriveFile,
  uploadDriveFile,
  deleteDriveFile,
} from "../services/googleDrive";
import { enforceRateLimit } from "../services/rateLimit";
import { constantTimeEqual, sha256 } from "../utils/crypto";
import { AppError, cleanText } from "../utils/http";
import {
  driveStoredName,
  safeOriginalName,
  validateImage,
} from "../utils/files";
import { driveAccess, publicEvent, publicEventDto } from "./helpers";

export const publicRoutes = new Hono<AppEnvironment>();

function formText(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

/** Non-reversible per-event fingerprint of a guest device id. */
function deviceHash(deviceId: string, eventId: string): Promise<string> {
  return sha256(`${deviceId}|${eventId}`);
}

publicRoutes.get("/events/:slug", async (c) => {
  await enforceRateLimit(
    c.env,
    c.req.raw,
    `event:${c.req.param("slug")}`,
    60,
    60,
  );
  const event = await publicEvent(c, c.req.param("slug"), c.req.query("token"));
  return c.json({ event: publicEventDto(event) });
});

publicRoutes.get("/events/:slug/photos", async (c) => {
  await enforceRateLimit(
    c.env,
    c.req.raw,
    `gallery:${c.req.param("slug")}`,
    60,
    60,
  );
  const event = await publicEvent(c, c.req.param("slug"), c.req.query("token"));
  if (!event.galleryEnabled)
    throw new AppError(403, "GALLERY_CLOSED", "הגלריה סגורה כרגע");
  const device = c.req.query("device");
  const myHash = device ? await deviceHash(device, event.id) : null;
  const photos = await c
    .get("firestore")
    .list<PhotoRecord>(`events/${event.id}/photos`, 200, "uploadedAt desc");
  const safe = photos
    .filter((photo) => photo.status === "approved" && photo.visible)
    .slice(0, 100)
    .map((photo) => ({
      id: photo.id,
      uploadedAt: photo.uploadedAt,
      guestName: photo.guestName,
      caption: photo.caption,
      hasThumbnail: Boolean(photo.thumbnailDriveFileId),
      mine: Boolean(
        myHash &&
        photo.uploaderDeviceHash &&
        photo.uploaderDeviceHash === myHash,
      ),
    }));
  return c.json({ photos: safe, nextCursor: null });
});

publicRoutes.get("/events/:slug/background", async (c) => {
  await enforceRateLimit(
    c.env,
    c.req.raw,
    `background:${c.req.param("slug")}`,
    120,
    60,
  );
  const event = await publicEvent(c, c.req.param("slug"), c.req.query("token"));
  if (!event.coverImageDriveFileId)
    throw new AppError(404, "BACKGROUND_NOT_FOUND", "לא הוגדרה תמונת רקע");
  const { accessToken } = await driveAccess(c, event.ownerId);
  const driveResponse = await fetchDriveFile(
    accessToken,
    event.coverImageDriveFileId,
  );
  const headers = new Headers();
  headers.set(
    "Content-Type",
    driveResponse.headers.get("Content-Type") ?? "image/jpeg",
  );
  headers.set("Cache-Control", "private, max-age=3600");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  return new Response(driveResponse.body, { status: 200, headers });
});

publicRoutes.post("/events/:slug/uploads", async (c) => {
  await enforceRateLimit(
    c.env,
    c.req.raw,
    `upload:${c.req.param("slug")}`,
    10,
    60,
  );
  const event = await publicEvent(c, c.req.param("slug"), c.req.query("token"));
  if (event.status !== "active" || !event.uploadEnabled)
    throw new AppError(403, "UPLOADS_CLOSED", "העלאת התמונות סגורה כרגע");
  const form = await c.req.formData();
  const original = form.get("original");
  const thumbnail = form.get("thumbnail");
  if (!(original instanceof File))
    throw new AppError(422, "MISSING_IMAGE", "לא צורפה תמונה");
  const mime = await validateImage(original, event.maxFileSizeMb * 1024 * 1024);
  const fingerprint = cleanText(formText(form, "fingerprint"), 128) || null;
  const deviceId = cleanText(formText(form, "deviceId"), 128);
  const uploaderDeviceHash = deviceId
    ? await deviceHash(deviceId, event.id)
    : null;
  const requestedUploadId = formText(form, "uploadId");
  if (
    requestedUploadId &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      requestedUploadId,
    )
  )
    throw new AppError(422, "INVALID_UPLOAD_ID", "מזהה ההעלאה אינו תקין");
  const photoId = requestedUploadId || crypto.randomUUID();
  const existingPhoto = await c
    .get("firestore")
    .get<PhotoRecord>(`events/${event.id}/photos/${photoId}`);
  if (existingPhoto) {
    if (existingPhoto.uploadFingerprint === fingerprint)
      return c.json({
        photo: {
          id: existingPhoto.id,
          status: existingPhoto.status,
          uploadedAt: existingPhoto.uploadedAt,
        },
      });
    throw new AppError(
      409,
      "UPLOAD_ID_CONFLICT",
      "מזהה ההעלאה כבר נמצא בשימוש",
    );
  }
  if (event.photoCount >= 2_000)
    throw new AppError(409, "EVENT_PHOTO_LIMIT", "האירוע הגיע למכסת התמונות");
  let thumbnailFile: File | null = null;
  if (thumbnail instanceof File && thumbnail.size > 0) {
    const thumbnailMime = await validateImage(thumbnail, 3 * 1024 * 1024);
    if (!["image/jpeg", "image/webp"].includes(thumbnailMime))
      throw new AppError(422, "INVALID_THUMBNAIL", "תצוגת התמונה אינה תקינה");
    thumbnailFile = thumbnail;
  }
  if (c.env.TURNSTILE_SECRET_KEY) {
    const turnstileToken = form.get("turnstileToken");
    const verification = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret: c.env.TURNSTILE_SECRET_KEY,
          response: typeof turnstileToken === "string" ? turnstileToken : "",
        }),
      },
    );
    const result = (await verification.json()) as { success?: boolean };
    if (!result.success)
      throw new AppError(403, "BOT_CHECK_FAILED", "אימות האבטחה נכשל");
  }
  const { accessToken } = await driveAccess(c, event.ownerId);
  const storedName = driveStoredName(photoId, original.name, mime);
  let driveFileId: string | undefined;
  let thumbnailDriveFileId: string | undefined;
  try {
    const uploads: Promise<void>[] = [
      uploadDriveFile(
        accessToken,
        original,
        storedName,
        event.originalsFolderId,
      ).then((id) => {
        driveFileId = id;
      }),
    ];
    if (thumbnailFile) {
      const extension = thumbnailFile.type === "image/webp" ? "webp" : "jpg";
      uploads.push(
        uploadDriveFile(
          accessToken,
          thumbnailFile,
          `${photoId}-thumb.${extension}`,
          event.thumbnailsFolderId,
        ).then((id) => {
          thumbnailDriveFileId = id;
        }),
      );
    }
    const uploadResults = await Promise.allSettled(uploads);
    const failedUpload = uploadResults.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    if (failedUpload) throw failedUpload.reason;
    if (!driveFileId)
      throw new AppError(502, "DRIVE_UPLOAD_FAILED", "העלאת הקובץ נכשלה");
    const approved = true;
    const now = new Date().toISOString();
    const photo: PhotoRecord = {
      id: photoId,
      eventId: event.id,
      driveFileId,
      thumbnailDriveFileId: thumbnailDriveFileId ?? null,
      originalFileName: safeOriginalName(original.name),
      storedFileName: storedName,
      mimeType: mime,
      sizeBytes: original.size,
      width: null,
      height: null,
      uploadedAt: now,
      uploadedByOwner: false,
      guestName: event.allowGuestNames
        ? cleanText(formText(form, "guestName"), 60) || null
        : null,
      caption: event.allowGuestCaptions
        ? cleanText(formText(form, "caption"), 240) || null
        : null,
      status: approved ? "approved" : "pending",
      visible: approved,
      uploadFingerprint: fingerprint,
      uploaderDeviceHash,
    };
    await c
      .get("firestore")
      .recordUpload(event.id, photoId, { ...photo }, approved);
    return c.json(
      { photo: { id: photoId, status: photo.status, uploadedAt: now } },
      201,
    );
  } catch (error) {
    if (thumbnailDriveFileId) {
      try {
        await deleteDriveFile(accessToken, thumbnailDriveFileId);
      } catch {
        /* best-effort cleanup */
      }
    }
    if (driveFileId) {
      try {
        await deleteDriveFile(accessToken, driveFileId);
      } catch {
        /* best-effort cleanup */
      }
    }
    throw error;
  }
});

publicRoutes.delete("/events/:slug/photos/:photoId", async (c) => {
  await enforceRateLimit(
    c.env,
    c.req.raw,
    `guestdelete:${c.req.param("slug")}`,
    20,
    60,
  );
  const event = await publicEvent(c, c.req.param("slug"), c.req.query("token"));
  const device = c.req.query("device");
  if (!device)
    throw new AppError(401, "DEVICE_REQUIRED", "לא ניתן לזהות את המכשיר");
  const photo = await c
    .get("firestore")
    .get<PhotoRecord>(`events/${event.id}/photos/${c.req.param("photoId")}`);
  if (!photo) throw new AppError(404, "PHOTO_NOT_FOUND", "התמונה לא נמצאה");
  const myHash = await deviceHash(device, event.id);
  if (
    !photo.uploaderDeviceHash ||
    !constantTimeEqual(photo.uploaderDeviceHash, myHash)
  )
    throw new AppError(403, "NOT_YOUR_PHOTO", "אפשר למחוק רק תמונות שהעליתם");
  const { accessToken } = await driveAccess(c, event.ownerId);
  await deleteDriveFile(accessToken, photo.driveFileId);
  if (photo.thumbnailDriveFileId)
    await deleteDriveFile(accessToken, photo.thumbnailDriveFileId);
  await c
    .get("firestore")
    .deletePhoto(event.id, photo.id, photo.status === "approved");
  return c.body(null, 204);
});

publicRoutes.get("/events/:slug/photos/:photoId/:variant", async (c) => {
  await enforceRateLimit(
    c.env,
    c.req.raw,
    `content:${c.req.param("slug")}`,
    180,
    60,
  );
  const event = await publicEvent(c, c.req.param("slug"), c.req.query("token"));
  if (!event.galleryEnabled)
    throw new AppError(403, "GALLERY_CLOSED", "הגלריה סגורה כרגע");
  const photo = await c
    .get("firestore")
    .get<PhotoRecord>(`events/${event.id}/photos/${c.req.param("photoId")}`);
  if (!photo || photo.status !== "approved" || !photo.visible)
    throw new AppError(404, "PHOTO_NOT_FOUND", "התמונה לא נמצאה");
  const variant = c.req.param("variant");
  if (!["thumbnail", "preview", "original"].includes(variant))
    throw new AppError(404, "VARIANT_NOT_FOUND", "גרסת התמונה אינה קיימת");
  if (variant === "original" && !event.allowDownloads)
    throw new AppError(403, "DOWNLOADS_DISABLED", "הורדת המקור אינה זמינה");
  const needsCompatiblePreview =
    variant === "preview" &&
    ["image/heic", "image/heif"].includes(photo.mimeType);
  let servesThumbnail = Boolean(
    photo.thumbnailDriveFileId &&
    (variant === "thumbnail" || needsCompatiblePreview),
  );
  let fileId = servesThumbnail
    ? (photo.thumbnailDriveFileId ?? photo.driveFileId)
    : photo.driveFileId;
  const { accessToken } = await driveAccess(c, event.ownerId);
  let driveResponse: Response;
  try {
    driveResponse = await fetchDriveFile(accessToken, fileId);
  } catch (error) {
    if (!servesThumbnail) throw error;
    servesThumbnail = false;
    fileId = photo.driveFileId;
    driveResponse = await fetchDriveFile(accessToken, fileId);
  }
  const headers = new Headers();
  headers.set(
    "Content-Type",
    servesThumbnail
      ? (driveResponse.headers.get("Content-Type") ?? "image/jpeg")
      : photo.mimeType,
  );
  headers.set(
    "Cache-Control",
    variant === "original" ? "private, no-store" : "private, max-age=3600",
  );
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
  return new Response(driveResponse.body, { status: 200, headers });
});
