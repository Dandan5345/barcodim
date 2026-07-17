import { AppError } from "../utils/http";

interface DriveFile {
  id?: string;
  name?: string;
  mimeType?: string;
}

function driveError(response: Response): AppError {
  if (response.status === 401)
    return new AppError(
      401,
      "DRIVE_RECONNECT_REQUIRED",
      "הרשאת Google Drive פגה; יש לחבר מחדש",
    );
  if (response.status === 403 || response.status === 507)
    return new AppError(
      503,
      "DRIVE_QUOTA_OR_ACCESS",
      "אין הרשאה לתיקייה או שמכסת Google Drive מלאה",
    );
  return new AppError(502, "DRIVE_REQUEST_FAILED", "פעולת Google Drive נכשלה");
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
  if (!response.ok) throw driveError(response);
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

async function uploadMultipartDriveFile(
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

function uploadedOffset(response: Response): number {
  const match = response.headers.get("Range")?.match(/bytes=0-(\d+)/);
  return match?.[1] ? Number(match[1]) + 1 : 0;
}

async function uploadResumableDriveFile(
  accessToken: string,
  file: File,
  storedName: string,
  parentId: string,
): Promise<string> {
  const initiation = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": file.type || "application/octet-stream",
        "X-Upload-Content-Length": String(file.size),
      },
      body: JSON.stringify({ name: storedName, parents: [parentId] }),
    },
  );
  if (!initiation.ok) throw driveError(initiation);
  const sessionUrl = initiation.headers.get("Location");
  if (!sessionUrl)
    throw new AppError(
      502,
      "DRIVE_UPLOAD_SESSION_FAILED",
      "יצירת העלאה מאובטחת נכשלה",
    );

  let offset = 0;
  let checkStatus = false;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    let response: Response;
    try {
      if (checkStatus) {
        response = await fetch(sessionUrl, {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Range": `bytes */${file.size}`,
          },
        });
      } else {
        const remaining = file.slice(offset, file.size, file.type);
        response = await fetch(sessionUrl, {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": file.type || "application/octet-stream",
            "Content-Range": `bytes ${offset}-${file.size - 1}/${file.size}`,
          },
          body: remaining,
        });
      }
    } catch {
      checkStatus = true;
      continue;
    }

    if (response.ok) {
      const result = (await response.json()) as DriveFile;
      if (result.id) return result.id;
      throw new AppError(502, "DRIVE_UPLOAD_FAILED", "העלאת הקובץ נכשלה");
    }
    if (response.status === 308) {
      offset = uploadedOffset(response);
      checkStatus = offset >= file.size;
      continue;
    }
    if (response.status >= 500) {
      checkStatus = true;
      continue;
    }
    throw driveError(response);
  }
  throw new AppError(
    502,
    "DRIVE_UPLOAD_INTERRUPTED",
    "העלאת הקובץ נקטעה; המערכת תנסה שוב",
  );
}

export function uploadDriveFile(
  accessToken: string,
  file: File,
  storedName: string,
  parentId: string,
): Promise<string> {
  return file.size > 5 * 1024 * 1024
    ? uploadResumableDriveFile(accessToken, file, storedName, parentId)
    : uploadMultipartDriveFile(accessToken, file, storedName, parentId);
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
