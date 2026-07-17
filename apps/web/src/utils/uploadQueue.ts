export interface DurableUpload {
  id: string;
  workerUrl: string;
  slug: string;
  token: string;
  file: File;
  thumbnail: File | null;
  guestName: string;
  caption: string;
  fingerprint: string;
  deviceId?: string;
  state?: "queued" | "uploading" | "failed";
  error?: string;
}

export interface UploadQueueStatus {
  type: "UPLOAD_QUEUE_STATUS";
  id: string;
  slug: string;
  state: "queued" | "uploading" | "done" | "error";
  error?: string;
}

interface ServiceWorkerWithSync extends ServiceWorkerRegistration {
  sync?: { register(tag: string): Promise<void> };
}

function serviceWorkerSupported(): boolean {
  return "serviceWorker" in navigator && window.isSecureContext;
}

async function registration(): Promise<ServiceWorkerWithSync> {
  if (!serviceWorkerSupported())
    throw new Error("הדפדפן אינו תומך בהעלאה ברקע");
  return await new Promise<ServiceWorkerWithSync>((resolve, reject) => {
    const timeout = window.setTimeout(
      () => reject(new Error("שירות ההעלאה לא נטען")),
      10_000,
    );
    void navigator.serviceWorker.ready.then((current) => {
      window.clearTimeout(timeout);
      resolve(current as ServiceWorkerWithSync);
    }, reject);
  });
}

function sendMessage<T>(message: unknown): Promise<T> {
  return registration().then(
    (current) =>
      new Promise<T>((resolve, reject) => {
        if (!current.active) {
          reject(new Error("שירות ההעלאה עדיין לא מוכן"));
          return;
        }
        const channel = new MessageChannel();
        const timeout = window.setTimeout(
          () => reject(new Error("שירות ההעלאה לא הגיב")),
          10_000,
        );
        channel.port1.onmessage = (event: MessageEvent<T>) => {
          window.clearTimeout(timeout);
          resolve(event.data);
        };
        current.active.postMessage(message, [channel.port2]);
      }),
  );
}

export async function queueDurableUpload(upload: DurableUpload): Promise<void> {
  const current = await registration();
  await sendMessage<{ ok: true }>({ type: "QUEUE_UPLOAD", upload });
  await current.sync?.register("event-memories-upload").catch(() => undefined);
}

export async function queuedUploads(): Promise<DurableUpload[]> {
  if (!serviceWorkerSupported()) return [];
  try {
    const result = await sendMessage<{ uploads: DurableUpload[] }>({
      type: "LIST_UPLOADS",
    });
    return result.uploads;
  } catch {
    return [];
  }
}

export function observeUploadQueue(
  listener: (status: UploadQueueStatus) => void,
): () => void {
  if (!serviceWorkerSupported()) return () => undefined;
  const handler = (event: MessageEvent<UploadQueueStatus>) => {
    if (event.data?.type === "UPLOAD_QUEUE_STATUS") listener(event.data);
  };
  navigator.serviceWorker.addEventListener("message", handler);
  return () => navigator.serviceWorker.removeEventListener("message", handler);
}

export function durableUploadsAvailable(): boolean {
  return serviceWorkerSupported();
}
