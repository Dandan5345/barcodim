import { AppError } from "../utils/http";

interface DriveFile {
  id?: string;
  name?: string;
  mimeType?: string;
}

async function driveJson<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  if (
    init.body &&
    !(init.body instanceof FormData) &&
    !headers.has("Content-Type")
  )
    headers.set("Content-Type", "application/json");
  const response = await fetch(url, { ...init, headers });
  if (!response.ok) {
    if (response.status === 401) {
      throw new AppError(
        401,
        "DRIVE_RECONNECT_REQUIRED",
        "הרשאת Google Drive פגה; יש לחבר מחדש",
      );
    }
    if (response.status === 403 || response.status === 507)
      throw new AppError(
        503,
        "DRIVE_QUOTA_OR_ACCESS",
        "אין הרשאה לתיקייה או שמכסת Google Drive מלאה",
      );
    throw new AppError(502, "DRIVE_REQUEST_FAILED", "פעולת Google Drive נכשלה");
  }
  return (await response.json()) as T;
}

export async function createDriveFolder(
  accessToken: string,
  name: string,
  parentId?: string,
): Promise<string> {
  const body: Record<string, unknown> = {
    name,
    mimeType: "application/vnd.google-apps.folder",
  };
  if (parentId) body.parents = [parentId];
  const file = await driveJson<DriveFile>(
    "https://www.googleapis.com/drive/v3/files?fields=id",
    accessToken,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
  if (!file.id)
    throw new AppError(502, "DRIVE_FOLDER_FAILED", "יצירת התיקייה נכשלה");
  return file.id;
}

export async function uploadDriveFile(
  accessToken: string,
  file: File,
  storedName: string,
  parentId: string,
): Promise<string> {
  const boundary = `event_memories_${crypto.randomUUID()}`;
  const metadata = JSON.stringify({ name: storedName, parents: [parentId] });
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
    `--${boundary}\r\nContent-Type: ${file.type || "application/octet-stream"}\r\n\r\n`,
    file,
    `\r\n--${boundary}--`,
  ]);
  const result = await driveJson<DriveFile>(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    },
  );
  if (!result.id)
    throw new AppError(502, "DRIVE_UPLOAD_FAILED", "העלאת הקובץ נכשלה");
  return result.id;
}

export async function deleteDriveFile(
  accessToken: string,
  fileId: string,
): Promise<void> {
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!response.ok && response.status !== 404)
    throw new AppError(502, "DRIVE_DELETE_FAILED", "מחיקת הקובץ מ-Drive נכשלה");
}

export async function fetchDriveFile(
  accessToken: string,
  fileId: string,
): Promise<Response> {
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!response.ok || !response.body)
    throw new AppError(404, "PHOTO_CONTENT_NOT_FOUND", "קובץ התמונה אינו זמין");
  return response;
}

export function driveFolderUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`;
}
