import {
  Check,
  Clipboard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  Image,
  ImagePlus,
  Palette,
  Pause,
  Play,
  QrCode,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { config } from "../config";
import { GuestExperience } from "../components/GuestExperience";
import { ThemeStudio, type ThemeStudioValue } from "../components/ThemeStudio";
import { useAuth } from "../hooks/useAuth";
import { api, ApiClientError } from "../services/api";
import type { EventTheme, EventView, PhotoView } from "../types";
import { createThumbnail } from "../utils/images";
import { DEFAULT_LAYOUT, DEFAULT_PALETTE, resolveTheme } from "../theme/themes";
import { downloadQrPng, downloadQrSvg, qrDataUrl } from "../utils/qr";

function themeToStudio(theme: EventTheme): ThemeStudioValue {
  const resolved = resolveTheme(theme);
  return {
    layout: theme.layout ?? resolved.layout ?? DEFAULT_LAYOUT,
    palette: theme.palette ?? resolved.palette ?? DEFAULT_PALETTE,
    primaryColor: theme.primaryColor,
    accentColor: theme.accentColor,
    textColor: theme.textColor,
    surfaceColor: theme.surfaceColor,
  };
}

function publicParts(
  publicUrl: string | undefined,
): { slug: string; token: string } | null {
  if (!publicUrl) return null;
  const hash = new URL(publicUrl).hash.replace(/^#/, "");
  const [path, query = ""] = hash.split("?");
  const slug = path?.split("/").filter(Boolean).at(-1);
  const token = new URLSearchParams(query).get("t");
  return slug && token ? { slug, token } : null;
}

export function ManageEventPage() {
  const { eventId = "" } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const [event, setEvent] = useState<EventView | null>(null);
  const [photos, setPhotos] = useState<PhotoView[]>([]);
  const [qr, setQr] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [themeDraft, setThemeDraft] = useState<ThemeStudioValue | null>(null);
  const [themeDirty, setThemeDirty] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [eventResult, photoResult] = await Promise.all([
        api.event(user, eventId),
        api.photos(user, eventId),
      ]);
      setEvent(eventResult.event);
      setThemeDraft((prev) => prev ?? themeToStudio(eventResult.event.theme));
      setPhotos(photoResult.photos);
      if (eventResult.event.publicUrl)
        setQr(await qrDataUrl(eventResult.event.publicUrl));
    } catch (reason) {
      setError(
        reason instanceof ApiClientError ? reason.message : "האירוע לא נטען",
      );
    } finally {
      setLoading(false);
    }
  }, [eventId, user]);
  useEffect(() => {
    void load();
  }, [load]);

  const parts = useMemo(
    () => publicParts(event?.publicUrl),
    [event?.publicUrl],
  );
  const contentUrl = (photo: PhotoView) =>
    parts
      ? `${config.workerUrl}/api/public/events/${encodeURIComponent(parts.slug)}/photos/${photo.id}/thumbnail?token=${encodeURIComponent(parts.token)}`
      : "";
  const backgroundUrl =
    parts && event?.hasBackgroundImage
      ? `${config.workerUrl}/api/public/events/${encodeURIComponent(parts.slug)}/background?token=${encodeURIComponent(parts.token)}`
      : "";
  const toggleEvent = async () => {
    if (!user || !event) return;
    setBusy("event");
    try {
      await api.eventAction(
        user,
        event.id,
        event.status === "active" ? "close" : "reopen",
      );
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "העדכון נכשל");
    } finally {
      setBusy(null);
    }
  };
  const toggleSetting = async (
    key: "uploadEnabled" | "galleryEnabled" | "confirmBeforeUpload",
    value: boolean,
  ) => {
    if (!user || !event) return;
    setEvent({ ...event, [key]: value });
    try {
      await api.updateEvent(user, event.id, { [key]: value });
    } catch (reason) {
      setEvent(event);
      setError(reason instanceof Error ? reason.message : "העדכון נכשל");
    }
  };
  const updateThemeDraft = (patch: Partial<ThemeStudioValue>) => {
    setThemeDraft((current) => (current ? { ...current, ...patch } : current));
    setThemeDirty(true);
  };
  const saveTheme = async () => {
    if (!user || !event || !themeDraft) return;
    setBusy("theme");
    setError(null);
    try {
      // Always send color fields: hex to set, null to clear stale overrides
      // left over from a previous palette (those used to keep forcing blue).
      const payload = {
        layout: themeDraft.layout,
        palette: themeDraft.palette,
        primaryColor: themeDraft.primaryColor ?? null,
        accentColor: themeDraft.accentColor ?? null,
        textColor: themeDraft.textColor ?? null,
        surfaceColor: themeDraft.surfaceColor ?? null,
      };
      const { event: updated } = await api.updateEvent(user, event.id, payload);
      setEvent(updated);
      setThemeDraft(themeToStudio(updated.theme));
      setThemeDirty(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "שמירת העיצוב נכשלה");
    } finally {
      setBusy(null);
    }
  };
  const photoAction = async (
    photo: PhotoView,
    action: "delete" | "visibility",
  ) => {
    if (!user || !event) return;
    if (
      action === "delete" &&
      !confirm("למחוק את התמונה גם מ־Google Drive? לא ניתן לבטל פעולה זו.")
    )
      return;
    setBusy(photo.id);
    try {
      if (action === "delete") await api.deletePhoto(user, event.id, photo.id);
      else if (action === "visibility")
        await api.updatePhoto(user, event.id, photo.id, !photo.visible);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "הפעולה נכשלה");
    } finally {
      setBusy(null);
    }
  };
  const changeBackground = async (file: File | undefined) => {
    if (!file || !user || !event) return;
    setBusy("background");
    setError(null);
    try {
      const optimized = (await createThumbnail(file)) ?? file;
      await api.uploadEventBackground(user, event.id, optimized);
      await load();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "תמונת הרקע לא נשמרה",
      );
    } finally {
      setBusy(null);
    }
  };
  const removeBackground = async () => {
    if (!user || !event || !event.hasBackgroundImage) return;
    setBusy("background");
    try {
      await api.deleteEventBackground(user, event.id);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "הסרת הרקע נכשלה");
    } finally {
      setBusy(null);
    }
  };
  const printQr = () => {
    if (!qr || !event) return;
    const popup = window.open("", "_blank", "noopener,noreferrer");
    if (!popup) {
      setError("הדפדפן חסם את חלון ההדפסה. אפשרו חלונות קופצים ונסו שוב.");
      return;
    }
    popup.document.write(
      `<!doctype html><html dir="rtl"><head><title>${event.title}</title><style>@page{size:A4;margin:15mm}body{font-family:Arial;text-align:center;display:grid;place-content:center;height:250mm;color:#241f1c}h1{font-size:44px}img{width:130mm;height:130mm}p{font-size:26px}</style></head><body><h1>${event.title.replace(/[<>]/g, "")}</h1><img src="${qr}"/><p>סרקו, צלמו ושתפו איתנו את הרגעים שלכם</p><script>onload=()=>print()</scr` +
        "ipt></body></html>",
    );
    popup.document.close();
  };

  if (loading)
    return (
      <main className="center-page">
        <div className="spinner" />
        <p>מכינים את האירוע…</p>
      </main>
    );
  if (!event)
    return (
      <main className="center-page">
        <h1>האירוע לא נמצא</h1>
        <Link to="/dashboard">חזרה לאירועים</Link>
      </main>
    );
  return (
    <main className="shell page-pad manage-page">
      <div className="breadcrumb">
        <Link to="/dashboard">האירועים שלי</Link>
        <span>←</span>
        {event.title}
      </div>
      {(location.state as { created?: boolean } | null)?.created && (
        <div className="notice success">
          האירוע נוצר! הקישור וה־QR מוכנים לשיתוף.
        </div>
      )}
      {(location.state as { backgroundWarning?: boolean } | null)
        ?.backgroundWarning && (
        <div className="notice warning">
          האירוע נוצר, אבל תמונת הרקע לא נשמרה. אפשר להעלות אותה שוב כאן.
        </div>
      )}
      {error && (
        <div className="notice error" role="alert">
          {error}
          <button onClick={() => setError(null)}>
            <X />
          </button>
        </div>
      )}
      <div
        className={`manage-hero ${backgroundUrl ? "has-background" : ""}`}
        style={
          {
            "--event-color": resolveTheme(themeDraft ?? event.theme).primary,
            ...(backgroundUrl
              ? {
                  backgroundImage: `linear-gradient(90deg, rgba(8,20,42,.88), rgba(8,20,42,.35)), url(${backgroundUrl})`,
                }
              : {}),
          } as React.CSSProperties
        }
      >
        <div>
          <span className={`status-pill ${event.status}`}>
            {event.status === "active" ? "האירוע פעיל" : "האירוע סגור"}
          </span>
          <h1>{event.title}</h1>
          <p>
            {event.eventDate
              ? new Intl.DateTimeFormat("he-IL", { dateStyle: "full" }).format(
                  new Date(event.eventDate),
                )
              : "ללא תאריך"}
          </p>
        </div>
        <div className="manage-hero-actions">
          <a
            className="button secondary"
            href={event.publicUrl}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink /> פתיחת הגלריה
          </a>
          <button
            className={`button ${event.status === "active" ? "danger-soft" : "primary"}`}
            onClick={() => void toggleEvent()}
            disabled={busy === "event"}
          >
            {event.status === "active" ? (
              <>
                <Pause /> סגירת האירוע
              </>
            ) : (
              <>
                <Play /> פתיחת האירוע
              </>
            )}
          </button>
        </div>
      </div>
      <div className="stats-grid">
        <article>
          <Image />
          <strong>{event.photoCount}</strong>
          <span>תמונות הועלו</span>
        </article>
        <article>
          <Check />
          <strong>{event.approvedPhotoCount ?? event.photoCount}</strong>
          <span>מופיעות בגלריה</span>
        </article>
        <article>
          <Eye />
          <strong>{event.galleryEnabled ? "פתוחה" : "סגורה"}</strong>
          <span>הגלריה הציבורית</span>
        </article>
      </div>
      <div className="manage-grid">
        <section className="panel qr-panel" id="qr">
          <div className="panel-title">
            <QrCode />
            <div>
              <h2>הקישור וה־QR</h2>
              <p>הדפיסו או שתפו עם האורחים</p>
            </div>
          </div>
          {qr && <img src={qr} alt={`QR לאירוע ${event.title}`} />}
          <div className="copy-field">
            <input
              readOnly
              value={event.publicUrl ?? ""}
              aria-label="קישור ציבורי"
            />
            <button
              onClick={() => {
                if (event.publicUrl)
                  void navigator.clipboard.writeText(event.publicUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
            >
              <Clipboard /> {copied ? "הועתק" : "העתקה"}
            </button>
          </div>
          <div className="qr-actions">
            <button
              className="button secondary small"
              onClick={() =>
                event.publicUrl &&
                void downloadQrPng(event.publicUrl, event.title)
              }
            >
              <Download /> PNG
            </button>
            <button
              className="button secondary small"
              onClick={() =>
                event.publicUrl &&
                void downloadQrSvg(event.publicUrl, event.title)
              }
            >
              <Download /> SVG
            </button>
            <button className="button secondary small" onClick={printQr}>
              <Download /> A4 להדפסה
            </button>
          </div>
        </section>
        <section className="panel settings-panel">
          <div className="panel-title">
            <Settings />
            <div>
              <h2>הגדרות מהירות</h2>
              <p>השינויים נשמרים מיד</p>
            </div>
          </div>
          <QuickToggle
            title="אפשר העלאת תמונות"
            checked={event.uploadEnabled}
            onChange={(v) => void toggleSetting("uploadEnabled", v)}
          />
          <QuickToggle
            title="הצג גלריה לאורחים"
            checked={event.galleryEnabled}
            onChange={(v) => void toggleSetting("galleryEnabled", v)}
          />
          <QuickToggle
            title="לשאול לפני העלאת תמונה"
            checked={Boolean(event.confirmBeforeUpload)}
            onChange={(v) => void toggleSetting("confirmBeforeUpload", v)}
          />
          <div className="background-manager">
            <span>
              <ImagePlus /> תמונת רקע לאורחים
            </span>
            <label className="button secondary small">
              <ImagePlus />{" "}
              {busy === "background"
                ? "שומרים…"
                : event.hasBackgroundImage
                  ? "החלפת רקע"
                  : "הוספת רקע"}
              <input
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                disabled={busy === "background"}
                onChange={(e) => {
                  void changeBackground(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {event.hasBackgroundImage && (
              <button
                className="button ghost small"
                onClick={() => void removeBackground()}
                disabled={busy === "background"}
              >
                <Trash2 /> הסרת רקע
              </button>
            )}
          </div>
          {event.driveFolderUrl && (
            <a
              className="drive-link"
              href={event.driveFolderUrl}
              target="_blank"
              rel="noreferrer"
            >
              <FolderOpen /> פתיחת תיקיית Google Drive <ExternalLink />
            </a>
          )}
        </section>
      </div>
      {themeDraft && (
        <section className="panel theme-panel">
          <div className="panel-title">
            <Palette />
            <div>
              <h2>עיצוב וערכת נושא</h2>
              <p>שנו את המראה של עמוד האורחים — התצוגה למטה מתעדכנת מיד.</p>
            </div>
          </div>
          <div className="theme-panel-layout">
            <div className="theme-panel-controls">
              <ThemeStudio value={themeDraft} onChange={updateThemeDraft} />
              <div className="theme-panel-actions">
                <button
                  className="button primary"
                  onClick={() => void saveTheme()}
                  disabled={!themeDirty || busy === "theme"}
                >
                  {busy === "theme"
                    ? "שומרים…"
                    : themeDirty
                      ? "שמירת העיצוב"
                      : "העיצוב שמור"}
                </button>
              </div>
            </div>
            <div className="theme-panel-preview">
              <div className="preview-label">
                <Eye /> תצוגה מקדימה לאורחים
              </div>
              <div className="gx-preview-shell">
                <GuestExperience
                  mode="preview"
                  theme={themeDraft}
                  title={event.title}
                  coupleNames={event.coupleNames}
                  eventDate={event.eventDate}
                  backgroundUrl={backgroundUrl || undefined}
                  uploadsOpen
                  galleryEnabled
                />
              </div>
            </div>
          </div>
        </section>
      )}
      <section className="panel photos-panel">
        <div className="panel-title">
          <Image />
          <div>
            <h2>תמונות האירוע</h2>
            <p>כל תמונה חדשה מתפרסמת מיד; אפשר להסתיר או למחוק בכל עת.</p>
          </div>
        </div>
        {photos.length === 0 ? (
          <div className="mini-empty">
            <Image />
            <h3>עדיין אין תמונות</h3>
            <p>שתפו את ה־QR והקסם יתחיל.</p>
          </div>
        ) : (
          <div className="admin-photo-grid">
            {photos.map((photo) => (
              <article className="admin-photo" key={photo.id}>
                {event.galleryEnabled && photo.status === "approved" ? (
                  <img
                    src={contentUrl(photo)}
                    alt={photo.caption ?? "תמונה מהאירוע"}
                    loading="lazy"
                  />
                ) : (
                  <div className="photo-placeholder">
                    <Image />
                  </div>
                )}
                <span
                  className={`photo-status ${photo.visible ? "approved" : "pending"}`}
                >
                  {photo.visible ? "בגלריה" : "מוסתרת"}
                </span>
                <div className="admin-photo-info">
                  <strong>{photo.guestName || "אורח/ת"}</strong>
                  <small>
                    {new Intl.DateTimeFormat("he-IL", {
                      dateStyle: "short",
                      timeStyle: "short",
                    }).format(new Date(photo.uploadedAt))}
                  </small>
                  {photo.caption && <p>{photo.caption}</p>}
                  <div>
                    <button
                      className="icon-button"
                      onClick={() => void photoAction(photo, "visibility")}
                      aria-label={photo.visible ? "הסתרה" : "הצגה"}
                    >
                      {photo.visible ? <EyeOff /> : <Eye />}
                    </button>
                    <button
                      className="icon-button delete"
                      onClick={() => void photoAction(photo, "delete")}
                      aria-label="מחיקה"
                      disabled={busy === photo.id}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function QuickToggle({
  title,
  checked,
  onChange,
}: {
  title: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="quick-toggle">
      <span>{title}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <i />
    </label>
  );
}
