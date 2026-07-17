import {
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Image as ImageIcon,
  LoaderCircle,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import {
  GuestExperience,
  type GuestPhoto,
} from "../components/GuestExperience";
import { config } from "../config";
import { api, ApiClientError } from "../services/api";
import type { EventView, PhotoView } from "../types";
import { createThumbnail, uploadPublicPhoto } from "../utils/images";
import {
  durableUploadsAvailable,
  observeUploadQueue,
  queuedUploads,
  queueDurableUpload,
} from "../utils/uploadQueue";

interface UploadItem {
  id: string;
  file: File;
  progress: number;
  state: "waiting" | "uploading" | "done" | "error";
  error?: string;
}

const DEVICE_KEY = "bc_device_id";

function guestDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

function uploadWithoutError(
  upload: UploadItem,
  state: UploadItem["state"],
  progress: number,
): UploadItem {
  const { error: _error, ...rest } = upload;
  return { ...rest, state, progress };
}

export function PublicEventPage() {
  const { slug = "" } = useParams();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("t") ?? "";
  const deviceId = useMemo(() => guestDeviceId(), []);
  const [event, setEvent] = useState<EventView | null>(null);
  const [photos, setPhotos] = useState<PhotoView[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [filter, setFilter] = useState<"all" | "mine">("all");
  const [pending, setPending] = useState<File[] | null>(null);
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const touchStart = useRef<number | null>(null);

  const loadPhotos = useCallback(async () => {
    if (!token) return;
    try {
      setPhotos((await api.publicPhotos(slug, token, deviceId)).photos);
    } catch (reason) {
      if (
        !(reason instanceof ApiClientError) ||
        reason.code !== "GALLERY_CLOSED"
      )
        setMessage(
          reason instanceof Error ? reason.message : "הגלריה לא נטענה",
        );
    }
  }, [slug, token, deviceId]);

  useEffect(() => {
    let active = true;
    void api
      .publicEvent(slug, token)
      .then(({ event: result }) => {
        if (!active) return;
        setEvent(result);
        setLoading(false);
        if (result.galleryEnabled) void loadPhotos();
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setMessage(
          reason instanceof Error ? reason.message : "הקישור אינו תקין",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadPhotos, slug, token]);

  useEffect(() => {
    if (!event?.galleryEnabled) return;
    const interval = window.setInterval(() => void loadPhotos(), 8_000);
    return () => window.clearInterval(interval);
  }, [event?.galleryEnabled, loadPhotos]);

  useEffect(() => {
    const stop = observeUploadQueue((status) => {
      if (status.slug !== slug) return;
      setUploads((current) =>
        current.map((upload) => {
          if (upload.id !== status.id) return upload;
          if (status.state === "done")
            return uploadWithoutError(upload, "done", 100);
          if (status.state === "error")
            return {
              ...upload,
              state: "error",
              error: status.error ?? "ההעלאה תתחדש אוטומטית",
            };
          return uploadWithoutError(
            upload,
            "uploading",
            Math.max(upload.progress, 10),
          );
        }),
      );
      if (status.state === "done") void loadPhotos();
    });
    void queuedUploads().then((queued) => {
      const relevant = queued.filter(
        (upload) => upload.slug === slug && upload.token === token,
      );
      if (!relevant.length) return;
      setUploads((current) => {
        const existing = new Set(current.map((upload) => upload.id));
        return [
          ...current,
          ...relevant
            .filter((upload) => !existing.has(upload.id))
            .map<UploadItem>((upload) => ({
              id: upload.id,
              file: upload.file,
              progress: upload.state === "failed" ? 0 : 10,
              state: upload.state === "failed" ? "error" : "uploading",
              ...(upload.error ? { error: upload.error } : {}),
            })),
        ];
      });
    });
    return stop;
  }, [loadPhotos, slug, token]);

  const uploadItems = async (items: UploadItem[]) => {
    if (!event) return;
    await Promise.all(
      items.map(async (item) => {
        if (item.file.size > event.maxFileSizeMb * 1024 * 1024) {
          setUploads((current) =>
            current.map((upload) =>
              upload.id === item.id
                ? {
                    ...upload,
                    state: "error",
                    error: `התמונה גדולה מ־${event.maxFileSizeMb}MB`,
                  }
                : upload,
            ),
          );
          return;
        }
        setUploads((current) =>
          current.map((upload) =>
            upload.id === item.id
              ? uploadWithoutError(upload, "uploading", 1)
              : upload,
          ),
        );
        try {
          const thumbnail = await createThumbnail(item.file);
          const fingerprint = `${item.file.name}:${item.file.size}:${item.file.lastModified}`;
          if (durableUploadsAvailable()) {
            try {
              await queueDurableUpload({
                id: item.id,
                workerUrl: config.workerUrl,
                slug,
                token,
                file: item.file,
                thumbnail,
                guestName: "",
                caption: "",
                fingerprint,
                deviceId,
              });
              setUploads((current) =>
                current.map((upload) =>
                  upload.id === item.id
                    ? uploadWithoutError(upload, "uploading", 10)
                    : upload,
                ),
              );
              return;
            } catch {
              // Use a foreground upload when background sync is unavailable.
            }
          }
          const form = new FormData();
          form.set("original", item.file);
          if (thumbnail) form.set("thumbnail", thumbnail);
          form.set("fingerprint", fingerprint);
          form.set("uploadId", item.id);
          if (deviceId) form.set("deviceId", deviceId);
          await uploadPublicPhoto(
            config.workerUrl,
            slug,
            token,
            form,
            (progress) =>
              setUploads((current) =>
                current.map((upload) =>
                  upload.id === item.id ? { ...upload, progress } : upload,
                ),
              ),
          );
          setUploads((current) =>
            current.map((upload) =>
              upload.id === item.id
                ? uploadWithoutError(upload, "done", 100)
                : upload,
            ),
          );
        } catch (reason) {
          setUploads((current) =>
            current.map((upload) =>
              upload.id === item.id
                ? {
                    ...upload,
                    state: "error",
                    error:
                      reason instanceof Error ? reason.message : "ההעלאה נכשלה",
                  }
                : upload,
            ),
          );
        }
      }),
    );
    await loadPhotos();
  };

  const startUploads = (files: File[]) => {
    const items = files.map<UploadItem>((file) => ({
      id: crypto.randomUUID(),
      file,
      progress: 0,
      state: "waiting",
    }));
    if (!items.length) return;
    setUploads((current) => [...items, ...current].slice(0, 20));
    void uploadItems(items);
  };

  const choose = (files: FileList | null) => {
    if (!files || !event) return;
    const list = Array.from(files).slice(0, event.maxFilesPerUpload);
    if (!list.length) return;
    if (event.confirmBeforeUpload) {
      setPending(list);
      return;
    }
    startUploads(list);
  };

  const pendingPreviews = useMemo(
    () => (pending ?? []).map((file) => URL.createObjectURL(file)),
    [pending],
  );
  useEffect(
    () => () => {
      pendingPreviews.forEach((url) => URL.revokeObjectURL(url));
    },
    [pendingPreviews],
  );

  const variantFor = (photo: PhotoView): "thumbnail" | "preview" =>
    photo.hasThumbnail ? "thumbnail" : "preview";
  const photoUrl = (photo: PhotoView, variant: "thumbnail" | "preview") =>
    `${config.workerUrl}/api/public/events/${encodeURIComponent(slug)}/photos/${photo.id}/${variant}?token=${encodeURIComponent(token)}`;
  const backgroundUrl = event?.hasBackgroundImage
    ? `${config.workerUrl}/api/public/events/${encodeURIComponent(slug)}/background?token=${encodeURIComponent(token)}`
    : "";
  const imageFailed = (photoId: string, variant: string) =>
    failedImages.has(`${photoId}:${variant}`);
  const markImageFailed = (photoId: string, variant: string) =>
    setFailedImages((current) => new Set(current).add(`${photoId}:${variant}`));

  const share = async () => {
    if (navigator.share) {
      await navigator.share({
        ...(event?.title ? { title: event.title } : {}),
        url: location.href,
      });
      return;
    }
    await navigator.clipboard.writeText(location.href);
    setMessage("הקישור הועתק");
    setTimeout(() => setMessage(null), 1800);
  };

  const deletePhoto = async (photoId: string) => {
    if (!confirm("למחוק את התמונה שהעליתם? לא ניתן לבטל פעולה זו.")) return;
    try {
      await api.publicDeletePhoto(slug, token, photoId, deviceId);
      setPhotos((current) => current.filter((photo) => photo.id !== photoId));
      setSelected(null);
      setMessage("התמונה נמחקה");
      setTimeout(() => setMessage(null), 1800);
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "המחיקה נכשלה");
    }
  };

  const visiblePhotos = useMemo(
    () => (filter === "mine" ? photos.filter((photo) => photo.mine) : photos),
    [photos, filter],
  );
  const moveModal = (direction: -1 | 1) =>
    setSelected((current) =>
      current === null
        ? null
        : (current + direction + visiblePhotos.length) % visiblePhotos.length,
    );

  if (loading)
    return (
      <main className="public-loading">
        <div className="spinner" />
        <p>פותחים את האלבום…</p>
      </main>
    );
  if (!event)
    return (
      <main className="public-loading">
        <Heart />
        <h1>לא הצלחנו לפתוח את האירוע</h1>
        <p>{message}</p>
      </main>
    );

  const uploadingCount = uploads.filter(
    (upload) => upload.state === "uploading" || upload.state === "waiting",
  ).length;
  const completedCount = uploads.filter(
    (upload) => upload.state === "done",
  ).length;

  const galleryPhotos: GuestPhoto[] = visiblePhotos.map((photo) => {
    const variant = variantFor(photo);
    return {
      id: photo.id,
      src: photoUrl(photo, variant),
      mine: photo.mine,
      failed: imageFailed(photo.id, variant),
    };
  });
  const hasMine = photos.some((photo) => photo.mine);
  const activePhoto = selected !== null ? visiblePhotos[selected] : undefined;

  const uploadsPanel = uploads.length > 0 && (
    <section className="instant-upload-panel glass-panel" aria-live="polite">
      <div className="instant-upload-head">
        <span>
          {uploadingCount > 0 ? <LoaderCircle className="spin" /> : <Check />}
          <strong>
            {uploadingCount > 0
              ? "מעלים עכשיו…"
              : `${completedCount} תמונות עלו לגלריה`}
          </strong>
        </span>
        <button onClick={() => setUploads([])} aria-label="סגירת מצב ההעלאה">
          <X />
        </button>
      </div>
      {uploads.slice(0, 4).map((item) => (
        <div className={`instant-upload-item ${item.state}`} key={item.id}>
          <span>{item.file.name}</span>
          <div>
            <i style={{ width: `${item.progress}%` }} />
          </div>
          {item.state === "error" && (
            <button onClick={() => void uploadItems([item])}>
              ניסיון נוסף
            </button>
          )}
        </div>
      ))}
      {uploadingCount > 0 && (
        <p>אפשר לצאת מהעמוד—ההעלאה נשמרת ותמשיך ברקע כשנתמך.</p>
      )}
    </section>
  );

  return (
    <>
      <GuestExperience
        mode="live"
        theme={event.theme}
        title={event.title}
        coupleNames={event.coupleNames}
        eventDate={event.eventDate}
        backgroundUrl={backgroundUrl || undefined}
        uploadsOpen={event.status === "active" && event.uploadEnabled}
        galleryEnabled={event.galleryEnabled}
        photos={galleryPhotos}
        onCamera={() => cameraInput.current?.click()}
        onGallery={() => galleryInput.current?.click()}
        onShare={() => void share()}
        onSelectPhoto={setSelected}
        onPhotoError={(photo) => {
          const original = photos.find((item) => item.id === photo.id);
          if (original) markImageFailed(photo.id, variantFor(original));
        }}
        onDeletePhoto={(photo) => void deletePhoto(photo.id)}
        showFilter={hasMine}
        filter={filter}
        onFilterChange={(value) => {
          setFilter(value);
          setSelected(null);
        }}
        uploadsSlot={uploadsPanel}
      >
        {message && <div className="public-toast">{message}</div>}
      </GuestExperience>

      <input
        className="sr-only"
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          choose(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        className="sr-only"
        ref={galleryInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple={event.allowMultipleUpload}
        onChange={(e) => {
          choose(e.target.files);
          e.target.value = "";
        }}
      />

      {pending && (
        <div
          className="upload-confirm"
          role="dialog"
          aria-modal="true"
          aria-label="אישור העלאת תמונות"
        >
          <div className="upload-confirm-card">
            <h2>
              <UploadCloud /> להעלות {pending.length} תמונות?
            </h2>
            <p>אלה התמונות שבחרתם. אפשר לאשר או לחזור ולבחור מחדש.</p>
            <div className="upload-confirm-grid">
              {pendingPreviews.map((url, index) => (
                <img key={url} src={url} alt={`תמונה ${index + 1}`} />
              ))}
            </div>
            <div className="upload-confirm-actions">
              <button className="button ghost" onClick={() => setPending(null)}>
                ביטול
              </button>
              <button
                className="button primary"
                onClick={() => {
                  startUploads(pending);
                  setPending(null);
                }}
              >
                אישור והעלאה <Check />
              </button>
            </div>
          </div>
        </div>
      )}

      {activePhoto && (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="תצוגת תמונה"
          onTouchStart={(e) => {
            touchStart.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const end = e.changedTouches[0]?.clientX;
            if (
              touchStart.current !== null &&
              end !== undefined &&
              Math.abs(end - touchStart.current) > 50
            )
              moveModal(end > touchStart.current ? 1 : -1);
          }}
        >
          <button
            className="lightbox-close"
            onClick={() => setSelected(null)}
            aria-label="סגירה"
          >
            <X />
          </button>
          {activePhoto.mine && (
            <button
              className="lightbox-delete"
              onClick={() => void deletePhoto(activePhoto.id)}
              aria-label="מחיקת התמונה שלי"
            >
              <Trash2 />
            </button>
          )}
          <button
            className="lightbox-nav prev"
            onClick={() => moveModal(-1)}
            aria-label="הקודמת"
          >
            <ChevronRight />
          </button>
          {!imageFailed(activePhoto.id, "preview") ? (
            <img
              src={photoUrl(activePhoto, "preview")}
              data-photo-id={activePhoto.id}
              onError={(e) =>
                markImageFailed(
                  e.currentTarget.dataset.photoId ?? "",
                  "preview",
                )
              }
              alt="תמונה מהאירוע"
            />
          ) : (
            <div className="heic-placeholder lightbox-placeholder">
              <ImageIcon />
              <span>המקור נשמר ב־Google Drive</span>
            </div>
          )}
          <button
            className="lightbox-nav next"
            onClick={() => moveModal(1)}
            aria-label="הבאה"
          >
            <ChevronLeft />
          </button>
        </div>
      )}
    </>
  );
}
