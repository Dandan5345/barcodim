import type { Context } from "hono";
import type { AppEnvironment } from "../types/env";
import type { EventRecord, GoogleConnection } from "../types/models";
import { decryptSecret, constantTimeEqual, sha256 } from "../utils/crypto";
import { AppError } from "../utils/http";
import { refreshAccessToken } from "../services/googleOAuth";

export async function ownerEvent(
  c: Context<AppEnvironment>,
  eventId: string,
): Promise<EventRecord> {
  const event = await c.get("firestore").get<EventRecord>(`events/${eventId}`);
  if (!event || event.ownerId !== c.get("authUser").uid)
    throw new AppError(404, "EVENT_NOT_FOUND", "האירוע לא נמצא");
  return event;
}

export async function driveAccess(
  c: Context<AppEnvironment>,
  uid: string,
): Promise<{ accessToken: string; connection: GoogleConnection }> {
  const connection = await c
    .get("firestore")
    .get<GoogleConnection>(`privateGoogleConnections/${uid}`);
  if (!connection)
    throw new AppError(
      409,
      "DRIVE_NOT_CONNECTED",
      "יש לחבר Google Drive לפני הפעולה",
    );
  const refreshToken = await decryptSecret(
    connection.encryptedRefreshToken,
    connection.encryptionIv,
    c.env.TOKEN_ENCRYPTION_KEY,
  );
  const accessToken = await refreshAccessToken(c.env, refreshToken);
  return { accessToken, connection };
}

export async function publicEvent(
  c: Context<AppEnvironment>,
  slug: string,
  token: string | undefined,
): Promise<EventRecord> {
  if (!token || token.length < 32)
    throw new AppError(401, "INVALID_EVENT_TOKEN", "קישור האירוע אינו תקין");
  const events = await c
    .get("firestore")
    .queryRoot<EventRecord>("events", "slug", slug, 2);
  const event = events[0];
  if (!event) throw new AppError(404, "EVENT_NOT_FOUND", "האירוע לא נמצא");
  const hash = await sha256(token);
  if (!constantTimeEqual(hash, event.publicTokenHash))
    throw new AppError(401, "INVALID_EVENT_TOKEN", "קישור האירוע אינו תקין");
  return event;
}

export async function eventToken(
  c: Context<AppEnvironment>,
  eventId: string,
): Promise<string> {
  const secret = await c
    .get("firestore")
    .get<{ ciphertext: string; iv: string }>(`privateEventSecrets/${eventId}`);
  if (!secret)
    throw new AppError(500, "EVENT_SECRET_MISSING", "קישור האירוע אינו זמין");
  return decryptSecret(
    secret.ciphertext,
    secret.iv,
    c.env.TOKEN_ENCRYPTION_KEY,
  );
}

export function publicUrl(
  c: Context<AppEnvironment>,
  event: EventRecord,
  token: string,
): string {
  return `${c.env.APP_PUBLIC_URL.replace(/\/$/, "")}/#/e/${encodeURIComponent(event.slug)}?t=${encodeURIComponent(token)}`;
}

export function ownerEventDto(event: EventRecord, link: string) {
  return {
    id: event.id,
    ownerId: event.ownerId,
    title: event.title,
    ...(event.coupleNames ? { coupleNames: event.coupleNames } : {}),
    eventType: event.eventType,
    slug: event.slug,
    eventDate: event.eventDate,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
    coverImageDriveFileId: event.coverImageDriveFileId,
    hasBackgroundImage: Boolean(event.coverImageDriveFileId),
    uploadEnabled: event.uploadEnabled,
    galleryEnabled: event.galleryEnabled,
    moderationEnabled: event.moderationEnabled,
    allowMultipleUpload: event.allowMultipleUpload,
    allowGuestCaptions: event.allowGuestCaptions,
    allowGuestNames: event.allowGuestNames,
    allowDownloads: event.allowDownloads,
    maxFileSizeMb: event.maxFileSizeMb,
    maxFilesPerUpload: event.maxFilesPerUpload,
    status: event.status,
    photoCount: event.photoCount,
    approvedPhotoCount: event.approvedPhotoCount,
    confirmBeforeUpload: Boolean(event.confirmBeforeUpload),
    theme: event.theme,
    publicUrl: link,
  };
}

export function publicEventDto(event: EventRecord) {
  return {
    id: event.id,
    title: event.title,
    coupleNames: event.coupleNames,
    eventType: event.eventType,
    eventDate: event.eventDate,
    uploadEnabled: event.uploadEnabled && event.status === "active",
    galleryEnabled: event.galleryEnabled,
    allowMultipleUpload: event.allowMultipleUpload,
    allowGuestCaptions: event.allowGuestCaptions,
    allowGuestNames: event.allowGuestNames,
    allowDownloads: event.allowDownloads,
    maxFileSizeMb: event.maxFileSizeMb,
    maxFilesPerUpload: event.maxFilesPerUpload,
    photoCount: event.approvedPhotoCount,
    hasBackgroundImage: Boolean(event.coverImageDriveFileId),
    confirmBeforeUpload: Boolean(event.confirmBeforeUpload),
    theme: event.theme,
    status: event.status,
  };
}
