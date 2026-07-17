import type { User } from "firebase/auth";
import { config } from "../config";
import type { ApiError, EventView, PhotoView } from "../types";

export class ApiClientError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  user?: User | null,
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  if (user) headers.set("Authorization", `Bearer ${await user.getIdToken()}`);
  const response = await fetch(`${config.workerUrl}${path}`, {
    ...init,
    headers,
  });
  if (!response.ok) {
    const fallback: ApiError = {
      error: { code: "REQUEST_FAILED", message: "הבקשה נכשלה" },
    };
    const payload = (await response.json().catch(() => fallback)) as ApiError;
    throw new ApiClientError(
      payload.error.code,
      payload.error.message,
      response.status,
    );
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  me: (user: User) => request("/api/me", { method: "POST" }, user),
  driveStatus: (user: User) =>
    request<{ connected: boolean; googleAccountEmail: string | null }>(
      "/api/drive/status",
      {},
      user,
    ),
  startDrive: (user: User, returnPath = "/dashboard") =>
    request<{ authorizationUrl: string }>(
      "/api/drive/connect/start",
      { method: "POST", body: JSON.stringify({ returnPath }) },
      user,
    ),
  disconnectDrive: (user: User) =>
    request("/api/drive/disconnect", { method: "POST" }, user),
  events: (user: User) =>
    request<{ events: EventView[] }>("/api/events", {}, user),
  event: (user: User, id: string) =>
    request<{ event: EventView }>(
      `/api/events/${encodeURIComponent(id)}`,
      {},
      user,
    ),
  createEvent: (user: User, data: unknown) =>
    request<{ event: EventView }>(
      "/api/events",
      { method: "POST", body: JSON.stringify(data) },
      user,
    ),
  updateEvent: (user: User, id: string, data: unknown) =>
    request<{ event: EventView }>(
      `/api/events/${encodeURIComponent(id)}`,
      { method: "PATCH", body: JSON.stringify(data) },
      user,
    ),
  uploadEventBackground: (user: User, id: string, file: File) => {
    const form = new FormData();
    form.set("background", file);
    return request<{ hasBackgroundImage: boolean }>(
      `/api/events/${encodeURIComponent(id)}/background`,
      { method: "POST", body: form },
      user,
    );
  },
  deleteEventBackground: (user: User, id: string) =>
    request(
      `/api/events/${encodeURIComponent(id)}/background`,
      { method: "DELETE" },
      user,
    ),
  eventAction: (user: User, id: string, action: "close" | "reopen") =>
    request(
      `/api/events/${encodeURIComponent(id)}/${action}`,
      { method: "POST" },
      user,
    ),
  photos: (user: User, id: string) =>
    request<{ photos: PhotoView[] }>(
      `/api/events/${encodeURIComponent(id)}/photos`,
      {},
      user,
    ),
  photoAction: (
    user: User,
    eventId: string,
    photoId: string,
    action: "approve" | "reject",
  ) =>
    request(
      `/api/events/${encodeURIComponent(eventId)}/photos/${encodeURIComponent(photoId)}/${action}`,
      { method: "POST" },
      user,
    ),
  updatePhoto: (
    user: User,
    eventId: string,
    photoId: string,
    visible: boolean,
  ) =>
    request(
      `/api/events/${encodeURIComponent(eventId)}/photos/${encodeURIComponent(photoId)}`,
      { method: "PATCH", body: JSON.stringify({ visible }) },
      user,
    ),
  deletePhoto: (user: User, eventId: string, photoId: string) =>
    request(
      `/api/events/${encodeURIComponent(eventId)}/photos/${encodeURIComponent(photoId)}`,
      { method: "DELETE" },
      user,
    ),
  publicEvent: (slug: string, token: string) =>
    request<{ event: EventView }>(
      `/api/public/events/${encodeURIComponent(slug)}?token=${encodeURIComponent(token)}`,
    ),
  publicPhotos: (slug: string, token: string, device?: string) =>
    request<{ photos: PhotoView[] }>(
      `/api/public/events/${encodeURIComponent(slug)}/photos?token=${encodeURIComponent(token)}${
        device ? `&device=${encodeURIComponent(device)}` : ""
      }`,
    ),
  publicDeletePhoto: (
    slug: string,
    token: string,
    photoId: string,
    device: string,
  ) =>
    request(
      `/api/public/events/${encodeURIComponent(slug)}/photos/${encodeURIComponent(photoId)}?token=${encodeURIComponent(token)}&device=${encodeURIComponent(device)}`,
      { method: "DELETE" },
    ),
};
