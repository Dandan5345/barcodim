const DATABASE_NAME = "event-memories-upload-queue";
const DATABASE_VERSION = 1;
const STORE_NAME = "uploads";
const SYNC_TAG = "event-memories-upload";

let activeProcessing = null;

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME))
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function storeRequest(mode, operation) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);
      const request = operation(store);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

const putUpload = (upload) =>
  storeRequest("readwrite", (store) => store.put(upload));
const deleteUpload = (id) =>
  storeRequest("readwrite", (store) => store.delete(id));
const listUploads = () => storeRequest("readonly", (store) => store.getAll());
const getUpload = (id) => storeRequest("readonly", (store) => store.get(id));

async function notifyClients(upload, state, error) {
  const clients = await self.clients.matchAll({
    includeUncontrolled: true,
    type: "window",
  });
  for (const client of clients) {
    client.postMessage({
      type: "UPLOAD_QUEUE_STATUS",
      id: upload.id,
      slug: upload.slug,
      state,
      ...(error ? { error } : {}),
    });
  }
}

async function responseError(response) {
  try {
    const payload = await response.json();
    return payload?.error?.message || "ההעלאה נכשלה";
  } catch {
    return "ההעלאה נכשלה";
  }
}

async function uploadOne(upload) {
  const processing = { ...upload, state: "uploading", error: undefined };
  await putUpload(processing);
  await notifyClients(processing, "uploading");

  const form = new FormData();
  form.set("original", processing.file);
  if (processing.thumbnail) form.set("thumbnail", processing.thumbnail);
  if (processing.guestName) form.set("guestName", processing.guestName);
  if (processing.caption) form.set("caption", processing.caption);
  if (processing.deviceId) form.set("deviceId", processing.deviceId);
  form.set("fingerprint", processing.fingerprint);
  form.set("uploadId", processing.id);

  try {
    const endpoint = `${processing.workerUrl}/api/public/events/${encodeURIComponent(processing.slug)}/uploads?token=${encodeURIComponent(processing.token)}`;
    const response = await fetch(endpoint, { method: "POST", body: form });
    if (!response.ok) {
      const message = await responseError(response);
      if (
        response.status < 500 &&
        response.status !== 408 &&
        response.status !== 429
      ) {
        await putUpload({ ...processing, state: "failed", error: message });
        await notifyClients(processing, "error", message);
        return;
      }
      throw new Error(message);
    }
    await deleteUpload(processing.id);
    await notifyClients(processing, "done");
  } catch (reason) {
    const message = reason instanceof Error ? reason.message : "אין חיבור לרשת";
    await putUpload({ ...processing, state: "queued", error: message });
    await notifyClients(processing, "error", `${message} — ננסה שוב אוטומטית`);
    try {
      await self.registration.sync.register(SYNC_TAG);
    } catch {
      // Background Sync is progressive enhancement; the queue resumes on activate/message.
    }
  }
}

async function runQueue() {
  if (activeProcessing) return activeProcessing;
  activeProcessing = (async () => {
    const uploads = (await listUploads()).filter(
      (upload) => upload.state !== "failed",
    );
    for (let index = 0; index < uploads.length; index += 3)
      await Promise.all(uploads.slice(index, index + 3).map(uploadOne));
  })();
  try {
    await activeProcessing;
  } finally {
    activeProcessing = null;
  }
}

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all([self.clients.claim(), runQueue()]));
});
self.addEventListener("sync", (event) => {
  if (event.tag === SYNC_TAG) event.waitUntil(runQueue());
});
self.addEventListener("message", (event) => {
  if (event.data?.type === "QUEUE_UPLOAD") {
    event.waitUntil(
      (async () => {
        const upload = {
          ...event.data.upload,
          state: "queued",
          error: undefined,
        };
        await putUpload(upload);
        event.ports[0]?.postMessage({ ok: true });
        await notifyClients(upload, "queued");
        await runQueue();
        const pending = await getUpload(upload.id);
        if (pending?.state === "queued" && !pending.error) await runQueue();
      })(),
    );
  }
  if (event.data?.type === "LIST_UPLOADS") {
    event.waitUntil(
      listUploads().then((uploads) => event.ports[0]?.postMessage({ uploads })),
    );
  }
  if (event.data?.type === "PROCESS_UPLOAD_QUEUE") event.waitUntil(runQueue());
});
