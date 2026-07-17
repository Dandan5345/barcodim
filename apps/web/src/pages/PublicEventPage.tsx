import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Image as ImageIcon,
  Images,
  LoaderCircle,
  Send,
  Share2,
  Upload,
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
  const [error, setError] = useState<string | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [guestName, setGuestName] = useState("");
  const [caption, setCaption] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const uploadRegion = useRef<HTMLDivElement>(null);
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
        setError(reason instanceof Error ? reason.message : "הגלריה לא נטענה");
    }
  }, [slug, token]);

  useEffect(() => {
    let active = true;
    void api
      .publicEvent(slug, token)
      .then(({ event: result }) => {
        if (active) {
          setEvent(result);
          setLoading(false);
          if (result.galleryEnabled) void loadPhotos();
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(
            reason instanceof Error ? reason.message : "הקישור אינו תקין",
          );
          setLoading(false);
        }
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

  const choose = (files: FileList | null) => {
    if (!files || !event) return;
    const selectedFiles = Array.from(files).slice(0, event.maxFilesPerUpload);
    setUploads(
      selectedFiles.map((file) => ({
        id: crypto.randomUUID(),
        file,
        progress: 0,
        state: "waiting",
      })),
    );
    setTimeout(
      () =>
        uploadRegion.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        }),
      50,
    );
  };

  const performUploads = async () => {
    if (!event) return;
    const pending = uploads.filter(
      (upload) => upload.state === "waiting" || upload.state === "error",
    );
    await Promise.all(
      pending.map(async (item) => {
        if (item.file.size > event.maxFileSizeMb * 1024 * 1024) {
          setUploads((current) =>
            current.map((upload) =>
              upload.id === item.id
                ? {
                    ...upload,
                    state: "error",
                    error: `מעל ${event.maxFileSizeMb}MB`,
                  }
                : upload,
            ),
          );
          return;
        }
        setUploads((current) =>
          current.map((upload) =>
            upload.id === item.id
              ? { ...upload, state: "uploading", progress: 1 }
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
                guestName: event.allowGuestNames ? guestName : "",
                caption: event.allowGuestCaptions ? caption : "",
                fingerprint,
              });
              setUploads((current) =>
                current.map((upload) =>
                  upload.id === item.id
                    ? { ...upload, state: "uploading", progress: 10 }
                    : upload,
                ),
              );
              return;
            } catch {
              // Continue with foreground upload when durable upload is unavailable.
            }
          }
          const form = new FormData();
          form.set("original", item.file);
          if (thumbnail) form.set("thumbnail", thumbnail);
          if (event.allowGuestNames) form.set("guestName", guestName);
          if (event.allowGuestCaptions) form.set("caption", caption);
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
                ? { ...upload, state: "done", progress: 100 }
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

  const photoUrl = (photo: PhotoView, variant: "thumbnail" | "preview") =>
    `${config.workerUrl}/api/public/events/${encodeURIComponent(slug)}/photos/${photo.id}/${variant}?token=${encodeURIComponent(token)}`;
  const imageFailed = (photoId: string, variant: string) =>
    failedImages.has(`${photoId}:${variant}`);
  const markImageFailed = (photoId: string, variant: string) =>
    setFailedImages((current) => {
      const next = new Set(current);
      next.add(`${photoId}:${variant}`);
      return next;
    });
  const share = async () => {
    if (navigator.share)
      await navigator.share({
        ...(event?.title ? { title: event.title } : {}),
        url: location.href,
      });
    else {
      await navigator.clipboard.writeText(location.href);
      setError("הקישור הועתק");
      setTimeout(() => setError(null), 1800);
    }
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
        <p>{error}</p>
      </main>
    );
  const allDone =
    uploads.length > 0 && uploads.every((upload) => upload.state === "done");
  return (
    <main
      className="public-event"
      style={
        { "--event-color": event.theme.primaryColor } as React.CSSProperties
      }
    >
      <header className="public-hero">
        <button
          className="share-button"
          onClick={() => void share()}
          aria-label="שיתוף"
        >
          <Share2 />
        </button>
        <span className="public-logo">
          <Heart fill="currentColor" /> Event Memories
        </span>
        <div>
          <small>ברוכים הבאים לאירוע של</small>
          <h1>{event.coupleNames || event.title}</h1>
          {event.eventDate && (
            <p>
              {new Intl.DateTimeFormat("he-IL", { dateStyle: "full" }).format(
                new Date(event.eventDate),
              )}
            </p>
          )}
          <span className="flourish">♡</span>
        </div>
      </header>
      <section className="public-content">
        <div className="welcome-copy">
          <h2>הרגעים שלכם, הזיכרונות של כולנו</h2>
          <p>צלמו, שתפו ועזרו לנו לשמור את הסיפור המלא של הערב.</p>
        </div>
        {event.status !== "active" || !event.uploadEnabled ? (
          <div className="public-notice">
            <Heart />
            <h2>העלאת התמונות הסתיימה</h2>
            <p>תודה לכל מי ששיתף איתנו רגעים.</p>
          </div>
        ) : (
          <>
            <div className="upload-choices">
              <button
                className="camera-choice"
                onClick={() => cameraInput.current?.click()}
              >
                <Camera />
                <span>
                  <strong>צלמו תמונה</strong>
                  <small>פתחו את המצלמה</small>
                </span>
              </button>
              <button onClick={() => galleryInput.current?.click()}>
                <Images />
                <span>
                  <strong>בחרו מהגלריה</strong>
                  <small>עד {event.maxFilesPerUpload} תמונות</small>
                </span>
              </button>
            </div>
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
              <div
                className="upload-region"
                ref={uploadRegion}
                aria-live="polite"
              >
                <div className="upload-region-title">
                  <h3>
                    {allDone
                      ? "התמונות הגיעו! 🎉"
                      : `${uploads.length} תמונות מוכנות`}
                  </h3>
                  <button
                    className="icon-button"
                    onClick={() => setUploads([])}
                    aria-label="סגירה"
                  >
                    <X />
                  </button>
                </div>
                {uploads.map((item) => (
                  <div className={`upload-item ${item.state}`} key={item.id}>
                    <span>
                      {item.state === "done" ? (
                        <Check />
                      ) : item.state === "uploading" ? (
                        <LoaderCircle className="spin" />
                      ) : (
                        <ImageIcon />
                      )}
                    </span>
                    <div>
                      <strong>{item.file.name}</strong>
                      <small>
                        {(item.file.size / 1024 / 1024).toFixed(1)} MB{" "}
                        {item.error && `• ${item.error}`}
                      </small>
                      <div className="progress">
                        <i style={{ width: `${item.progress}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
                {uploads.some((upload) => upload.state === "uploading") && (
                  <p className="upload-background-note">
                    אפשר להמשיך לגלוש או לצאת מהעמוד. ההעלאה נשמרת ותתחדש
                    אוטומטית אם החיבור ייקטע.
                  </p>
                )}
                {!allDone && (
                  <div className="guest-fields">
                    {event.allowGuestNames && (
                      <input
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        maxLength={60}
                        placeholder="השם שלכם (לא חובה)"
                      />
                    )}
                    {event.allowGuestCaptions && (
                      <input
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        maxLength={240}
                        placeholder="כמה מילים על הרגע (לא חובה)"
                      />
                    )}
                    <button
                      className="button primary full"
                      onClick={() => void performUploads()}
                      disabled={uploads.some(
                        (upload) => upload.state === "uploading",
                      )}
                    >
                      <Upload /> העלאת התמונות
                    </button>
                  </div>
                )}
                {allDone && (
                  <button
                    className="button secondary full"
                    onClick={() => setUploads([])}
                  >
                    <Camera /> העלאת תמונות נוספות
                  </button>
                )}
              </div>
            )}
          </>
        )}
        <section className="live-gallery">
          <div className="gallery-heading">
            <div>
              <span className="eyebrow">הגלריה החיה</span>
              <h2>הרגעים שכבר שותפו</h2>
            </div>
            <span>{photos.length} תמונות</span>
          </div>
          {!event.galleryEnabled ? (
            <div className="public-notice">
              <EyeIcon />
              <h3>הגלריה סגורה כרגע</h3>
            </div>
          ) : photos.length === 0 ? (
            <div className="gallery-empty">
              <Camera />
              <h3>היו הראשונים לשתף רגע</h3>
              <p>התמונה הראשונה תופיע כאן מיד אחרי ההעלאה.</p>
            </div>
          ) : (
            <div className="masonry">
              {photos.map((photo, index) => {
                const variant = photo.hasThumbnail ? "thumbnail" : "preview";
                return !imageFailed(photo.id, variant) ? (
                  <button key={photo.id} onClick={() => setSelected(index)}>
                    <img
                      src={photoUrl(photo, variant)}
                      loading="lazy"
                      onError={() => markImageFailed(photo.id, variant)}
                      alt={
                        photo.caption ??
                        `תמונה מהאירוע מאת ${photo.guestName ?? "אורח"}`
                      }
                    />
                    {(photo.guestName || photo.caption) && (
                      <span>{photo.caption || photo.guestName}</span>
                    )}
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
      </section>
      {event.uploadEnabled && event.status === "active" && (
        <button
          className="floating-upload"
          onClick={() => galleryInput.current?.click()}
        >
          <Upload /> העלאת תמונה
        </button>
      )}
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
              onError={(event) =>
                markImageFailed(
                  event.currentTarget.dataset.photoId ?? "",
                  "preview",
                )
              }
              alt={photos[selected].caption ?? "תמונה מהאירוע"}
            />
          ) : (
            <div className="heic-placeholder lightbox-placeholder">
              <ImageIcon />
              <span>
                המקור נשמר ב־Google Drive, אך הדפדפן לא תומך בתצוגה שלו
              </span>
            </div>
          )}
          <button
            className="lightbox-nav next"
            onClick={() => moveModal(1)}
            aria-label="הבאה"
          >
            <ChevronLeft />
          </button>
          {(photos[selected].caption || photos[selected].guestName) && (
            <div>
              <strong>{photos[selected].guestName}</strong>
              <p>{photos[selected].caption}</p>
            </div>
          )}
        </div>
      )}
      <footer className="public-footer">
        <Heart fill="currentColor" /> נוצר באהבה עם Event Memories
      </footer>
    </main>
  );
}

function EyeIcon() {
  return <Send />;
}
