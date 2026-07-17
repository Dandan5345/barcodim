import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Heart,
  Image as ImageIcon,
  Images,
  LoaderCircle,
  Share2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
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
  const [event, setEvent] = useState<EventView | null>(null);
  const [photos, setPhotos] = useState<PhotoView[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const touchStart = useRef<number | null>(null);

  const loadPhotos = useCallback(async () => {
    if (!token) return;
    try {
      setPhotos((await api.publicPhotos(slug, token)).photos);
    } catch (reason) {
      if (
        !(reason instanceof ApiClientError) ||
        reason.code !== "GALLERY_CLOSED"
      )
        setMessage(
          reason instanceof Error ? reason.message : "הגלריה לא נטענה",
        );
    }
  }, [slug, token]);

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

  const choose = (files: FileList | null) => {
    if (!files || !event) return;
    const items = Array.from(files)
      .slice(0, event.maxFilesPerUpload)
      .map<UploadItem>((file) => ({
        id: crypto.randomUUID(),
        file,
        progress: 0,
        state: "waiting",
      }));
    if (!items.length) return;
    setUploads((current) => [...items, ...current].slice(0, 20));
    void uploadItems(items);
  };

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
  const moveModal = (direction: -1 | 1) =>
    setSelected((current) =>
      current === null
        ? null
        : (current + direction + photos.length) % photos.length,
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
  return (
    <main
      className={`public-event public-event-v2 theme-${event.theme.backgroundStyle || "glass"} ${backgroundUrl ? "has-event-background" : ""}`}
      style={
        { "--event-color": event.theme.primaryColor } as React.CSSProperties
      }
    >
      <div
        className="public-event-backdrop"
        style={
          backgroundUrl
            ? { backgroundImage: `url(${backgroundUrl})` }
            : undefined
        }
      />
      <div className="public-event-overlay" />
      <header className="public-topbar">
        <span className="public-logo-v2">
          <i>
            <Heart fill="currentColor" />
          </i>
          <b>
            Event Memories <em>barcodim</em>
          </b>
        </span>
        <button
          className="share-button-v2"
          onClick={() => void share()}
          aria-label="שיתוף הקישור"
        >
          <Share2 />
        </button>
      </header>

      <section className="guest-stage">
        <div className="event-welcome-glass">
          <small>ברוכים הבאים לאירוע של</small>
          <h1>{event.coupleNames || event.title}</h1>
          {event.eventDate && (
            <p>
              {new Intl.DateTimeFormat("he-IL", { dateStyle: "full" }).format(
                new Date(event.eventDate),
              )}
            </p>
          )}
        </div>

        {event.status !== "active" || !event.uploadEnabled ? (
          <div className="public-notice glass-panel">
            <Heart />
            <h2>העלאת התמונות הסתיימה</h2>
            <p>תודה לכל מי ששיתף איתנו רגעים.</p>
          </div>
        ) : (
          <div className="guest-actions" aria-label="בחירת מקור התמונה">
            <button
              className="guest-action camera-action"
              onClick={() => cameraInput.current?.click()}
            >
              <span>
                <Camera />
              </span>
              <strong>פתיחת מצלמה</strong>
              <small>צלמו והעלו מיד</small>
            </button>
            <button
              className="guest-action gallery-action"
              onClick={() => galleryInput.current?.click()}
            >
              <span>
                <Images />
              </span>
              <strong>בחירה מהגלריה</strong>
              <small>אפשר לבחור כמה תמונות</small>
            </button>
          </div>
        )}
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

        {uploads.length > 0 && (
          <section
            className="instant-upload-panel glass-panel"
            aria-live="polite"
          >
            <div className="instant-upload-head">
              <span>
                {uploadingCount > 0 ? (
                  <LoaderCircle className="spin" />
                ) : (
                  <Check />
                )}
                <strong>
                  {uploadingCount > 0
                    ? "מעלים עכשיו…"
                    : `${completedCount} תמונות עלו לגלריה`}
                </strong>
              </span>
              <button
                onClick={() => setUploads([])}
                aria-label="סגירת מצב ההעלאה"
              >
                <X />
              </button>
            </div>
            {uploads.slice(0, 4).map((item) => (
              <div
                className={`instant-upload-item ${item.state}`}
                key={item.id}
              >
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
        )}
        {message && <div className="public-toast">{message}</div>}
      </section>

      <section className="live-gallery live-gallery-v2">
        <div className="gallery-heading">
          <div>
            <span className="eyebrow">האלבום החי</span>
            <h2>תמונות שכבר עלו</h2>
          </div>
          <span>{photos.length} תמונות</span>
        </div>
        {!event.galleryEnabled ? (
          <div className="public-notice glass-panel">
            <Eye />
            <h3>הגלריה סגורה כרגע</h3>
          </div>
        ) : photos.length === 0 ? (
          <div className="gallery-empty glass-panel">
            <Camera />
            <h3>התמונה הראשונה מחכה לכם</h3>
            <p>כל תמונה מופיעה כאן מיד אחרי ההעלאה.</p>
          </div>
        ) : (
          <div className="masonry masonry-v2">
            {photos.map((photo, index) => {
              const variant = photo.hasThumbnail ? "thumbnail" : "preview";
              return !imageFailed(photo.id, variant) ? (
                <button key={photo.id} onClick={() => setSelected(index)}>
                  <img
                    src={photoUrl(photo, variant)}
                    loading="lazy"
                    onError={() => markImageFailed(photo.id, variant)}
                    alt="תמונה מהאירוע"
                  />
                </button>
              ) : (
                <div className="heic-placeholder" key={photo.id}>
                  <ImageIcon />
                  <span>התמונה המקורית נשמרה</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {selected !== null && photos[selected] && (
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
          <button
            className="lightbox-nav prev"
            onClick={() => moveModal(-1)}
            aria-label="הקודמת"
          >
            <ChevronRight />
          </button>
          {!imageFailed(photos[selected].id, "preview") ? (
            <img
              src={photoUrl(photos[selected], "preview")}
              data-photo-id={photos[selected].id}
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
      <footer className="public-footer public-footer-v2">
        <Heart fill="currentColor" /> Event Memories barcodim{" "}
        <span>• זיכרונות מהאירוע</span>
      </footer>
    </main>
  );
}
