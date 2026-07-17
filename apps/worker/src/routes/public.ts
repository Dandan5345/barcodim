import { Hono } from "hono";
import type { AppEnvironment } from "../types/env";
import type { PhotoRecord } from "../types/models";
import {
  fetchDriveFile,
  uploadDriveFile,
  deleteDriveFile,
} from "../services/googleDrive";
import { enforceRateLimit } from "../services/rateLimit";
import { AppError, cleanText } from "../utils/http";
import {
  extensionForMime,
  safeOriginalName,
  validateImage,
} from "../utils/files";
import { driveAccess, publicEvent, publicEventDto } from "./helpers";

export const publicRoutes = new Hono<AppEnvironment>();

function formText(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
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
    }));
  return c.json({ photos: safe, nextCursor: null });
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
  if (event.photoCount >= 2_000)
    throw new AppError(409, "EVENT_PHOTO_LIMIT", "האירוע הגיע למכסת התמונות");
  const form = await c.req.formData();
  const original = form.get("original");
  const thumbnail = form.get("thumbnail");
  if (!(original instanceof File))
    throw new AppError(422, "MISSING_IMAGE", "לא צורפה תמונה");
  const mime = await validateImage(original, event.maxFileSizeMb * 1024 * 1024);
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
  const photoId = crypto.randomUUID();
  const storedName = `${photoId}.${extensionForMime(mime)}`;
  let driveFileId: string | undefined;
  let thumbnailDriveFileId: string | undefined;
  try {
    driveFileId = await uploadDriveFile(
      accessToken,
      original,
      storedName,
      event.originalsFolderId,
    );
    if (thumbnailFile) {
      const extension = thumbnailFile.type === "image/webp" ? "webp" : "jpg";
      thumbnailDriveFileId = await uploadDriveFile(
        accessToken,
        thumbnailFile,
        `${photoId}-thumb.${extension}`,
        event.thumbnailsFolderId,
      );
    }
    const approved = !event.moderationEnabled;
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
      uploadFingerprint: cleanText(formText(form, "fingerprint"), 128) || null,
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
  const fileId =
    variant === "thumbnail" && photo.thumbnailDriveFileId
      ? photo.thumbnailDriveFileId
      : photo.driveFileId;
  const { accessToken } = await driveAccess(c, event.ownerId);
  const driveResponse = await fetchDriveFile(accessToken, fileId);
  const headers = new Headers();
  headers.set(
    "Content-Type",
    variant === "thumbnail" && photo.thumbnailDriveFileId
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
