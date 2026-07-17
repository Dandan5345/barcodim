import {
  ArrowLeft,
  Calendar,
  Check,
  Cloud,
  Eye,
  Heart,
  ImagePlus,
  Palette,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GuestExperience } from "../components/GuestExperience";
import { ThemeStudio, type ThemeStudioValue } from "../components/ThemeStudio";
import { useAuth } from "../hooks/useAuth";
import { api, ApiClientError } from "../services/api";
import { DEFAULT_LAYOUT, DEFAULT_PALETTE } from "../theme/themes";
import { createThumbnail } from "../utils/images";

interface FormState {
  title: string;
  coupleNames: string;
  eventType: string;
  eventDate: string;
  allowMultipleUpload: boolean;
  allowDownloads: boolean;
  maxFileSizeMb: number;
  maxFilesPerUpload: number;
  theme: ThemeStudioValue;
  confirmBeforeUpload: boolean;
  legalConsent: boolean;
}

const initial: FormState = {
  title: "",
  coupleNames: "",
  eventType: "wedding",
  eventDate: "",
  allowMultipleUpload: true,
  allowDownloads: false,
  maxFileSizeMb: 25,
  maxFilesPerUpload: 10,
  theme: { layout: DEFAULT_LAYOUT, palette: DEFAULT_PALETTE },
  confirmBeforeUpload: false,
  legalConsent: false,
};

export function NewEventPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(initial);
  const [background, setBackground] = useState<File | null>(null);
  const [drive, setDrive] = useState<{
    connected: boolean;
    googleAccountEmail: string | null;
  } | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const previewUrl = useMemo(
    () => (background ? URL.createObjectURL(background) : ""),
    [background],
  );

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );
  useEffect(() => {
    if (!user) return;
    void api
      .driveStatus(user)
      .then(setDrive)
      .catch(() => setDrive({ connected: false, googleAccountEmail: null }));
  }, [user]);
  useEffect(() => {
    if (!previewOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [previewOpen]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const updateTheme = (patch: Partial<ThemeStudioValue>) =>
    setForm((current) => ({
      ...current,
      theme: { ...current.theme, ...patch },
    }));

  const connectDrive = async () => {
    if (!user) return;
    setConnecting(true);
    setError(null);
    try {
      const { authorizationUrl } = await api.startDrive(
        user,
        "/dashboard/events/new",
      );
      window.location.assign(authorizationUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "החיבור נכשל");
      setConnecting(false);
    }
  };

  const submit = async (submitEvent: FormEvent) => {
    submitEvent.preventDefault();
    if (!user || !drive?.connected) return;
    setSaving(true);
    setError(null);
    try {
      const { theme } = form;
      const result = await api.createEvent(user, {
        title: form.title,
        coupleNames: form.coupleNames || undefined,
        eventType: form.eventType,
        eventDate: form.eventDate || null,
        allowMultipleUpload: form.allowMultipleUpload,
        allowDownloads: form.allowDownloads,
        maxFileSizeMb: form.maxFileSizeMb,
        maxFilesPerUpload: form.maxFilesPerUpload,
        confirmBeforeUpload: form.confirmBeforeUpload,
        legalConsent: form.legalConsent,
        layout: theme.layout,
        palette: theme.palette,
        ...(theme.primaryColor ? { primaryColor: theme.primaryColor } : {}),
        ...(theme.accentColor ? { accentColor: theme.accentColor } : {}),
        ...(theme.textColor ? { textColor: theme.textColor } : {}),
        ...(theme.surfaceColor ? { surfaceColor: theme.surfaceColor } : {}),
        moderationEnabled: false,
        allowGuestNames: false,
        allowGuestCaptions: false,
      });
      let backgroundWarning = false;
      if (background) {
        try {
          const optimized = (await createThumbnail(background)) ?? background;
          await api.uploadEventBackground(user, result.event.id, optimized);
        } catch {
          backgroundWarning = true;
        }
      }
      void navigate(`/dashboard/events/${result.event.id}`, {
        replace: true,
        state: { created: true, backgroundWarning },
      });
    } catch (reason) {
      setError(
        reason instanceof ApiClientError
          ? reason.message
          : "יצירת האירוע נכשלה",
      );
      setSaving(false);
    }
  };

  const driveReady = Boolean(drive?.connected);
  const canSubmit = driveReady && form.legalConsent && !saving;

  return (
    <main className="shell page-pad create-page create-page-v2">
      <header className="create-header">
        <Link className="create-back" to="/dashboard">
          <ArrowLeft /> האירועים שלי
        </Link>
        <h1>אירוע חדש</h1>
        <p>ארבעה צעדים קצרים, ובסוף תקבלו קישור ו־QR מוכנים לשיתוף.</p>
        <ol className="create-progress" aria-label="שלבי יצירת אירוע">
          <li className={driveReady ? "done" : "active"}>
            <span>1</span> חיבור
          </li>
          <li
            className={
              driveReady && form.title.trim()
                ? "done"
                : driveReady
                  ? "active"
                  : ""
            }
          >
            <span>2</span> פרטים
          </li>
          <li className={driveReady && form.title.trim() ? "active" : ""}>
            <span>3</span> עיצוב
          </li>
          <li className={form.legalConsent ? "done" : ""}>
            <span>4</span> סיום
          </li>
        </ol>
        <button
          className="button secondary create-mobile-preview-button"
          type="button"
          onClick={() => setPreviewOpen(true)}
        >
          <Eye /> צפייה במסך של האורחים
        </button>
      </header>

      <form className="create-layout" onSubmit={(event) => void submit(event)}>
        <div className="form-stack">
          <section
            id="create-drive"
            className={`create-step drive-connect-card ${driveReady ? "connected" : ""}`}
          >
            <div className="create-step-head">
              <span className="create-step-num">1</span>
              <div>
                <h2>
                  {driveReady ? "Google Drive מחובר" : "חיבור Google Drive"}
                </h2>
                <p>
                  {driveReady
                    ? `התמונות יישמרו ב־${drive?.googleAccountEmail ?? "Drive שלכם"}`
                    : "שלב חובה — בלי זה לא ניתן ליצור אירוע."}
                </p>
              </div>
            </div>
            <span className="drive-connect-icon" aria-hidden>
              {driveReady ? <Check /> : <Cloud />}
            </span>
            {!driveReady && drive === null && (
              <span className="drive-loading" role="status">
                בודקים את החיבור…
              </span>
            )}
            {!driveReady && drive && (
              <button
                className="button drive-button"
                type="button"
                onClick={() => void connectDrive()}
                disabled={connecting}
              >
                <Cloud /> {connecting ? "פותחים את Google…" : "חיבור עכשיו"}
              </button>
            )}
          </section>

          <section
            id="create-details"
            className="form-card glass-form-card create-step"
          >
            <div className="create-step-head">
              <span className="create-step-num">2</span>
              <div>
                <h2>פרטי האירוע</h2>
                <p>מה האורחים יראו אחרי סריקת ה־QR</p>
              </div>
              <Heart className="create-step-icon" />
            </div>
            <label>
              <span className="field-label">
                שם האירוע <em>חובה</em>
              </span>
              <input
                required
                minLength={2}
                maxLength={100}
                value={form.title}
                onChange={(e) => update("title", e.target.value)}
                placeholder="למשל: החתונה של מאיה ועידו"
                autoComplete="off"
              />
            </label>
            <div className="field-row">
              <label>
                <span className="field-label">
                  שמות בעלי השמחה <small>רשות</small>
                </span>
                <input
                  maxLength={120}
                  value={form.coupleNames}
                  onChange={(e) => update("coupleNames", e.target.value)}
                  placeholder="מאיה ועידו"
                  autoComplete="off"
                />
              </label>
              <label>
                <span className="field-label">סוג אירוע</span>
                <select
                  value={form.eventType}
                  onChange={(e) => update("eventType", e.target.value)}
                >
                  <option value="wedding">חתונה</option>
                  <option value="birthday">יום הולדת</option>
                  <option value="bar_mitzvah">בר/בת מצווה</option>
                  <option value="business">אירוע עסקי</option>
                  <option value="other">אחר</option>
                </select>
              </label>
            </div>
            <label>
              <span className="field-label">
                תאריך האירוע <small>רשות</small>
              </span>
              <span className="input-icon">
                <Calendar />
                <input
                  type="date"
                  value={form.eventDate}
                  onChange={(e) => update("eventDate", e.target.value)}
                />
              </span>
            </label>
            <label
              className={`background-picker ${previewUrl ? "has-image" : ""}`}
            >
              {previewUrl ? (
                <img src={previewUrl} alt="תצוגה מקדימה של הרקע" />
              ) : (
                <span>
                  <ImagePlus />
                  <strong>תמונת רקע (אופציונלי)</strong>
                  <small>תמונה של הזוג או המקום</small>
                </span>
              )}
              <input
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                onChange={(event) =>
                  setBackground(event.target.files?.[0] ?? null)
                }
              />
              {previewUrl && <i>החלפת תמונה</i>}
            </label>
          </section>

          <section
            id="create-design"
            className="form-card glass-form-card create-step"
          >
            <div className="create-step-head">
              <span className="create-step-num">3</span>
              <div>
                <h2>עיצוב העמוד</h2>
                <p>בחרו מבנה וצבעים — אפשר לשנות גם אחר כך</p>
              </div>
              <Palette className="create-step-icon" />
            </div>
            <ThemeStudio value={form.theme} onChange={updateTheme} />
          </section>

          <section
            id="create-settings"
            className="form-card glass-form-card create-step"
          >
            <div className="create-step-head">
              <span className="create-step-num">4</span>
              <div>
                <h2>הגדרות העלאה</h2>
                <p>איך האורחים יעלו תמונות</p>
              </div>
              <ShieldCheck className="create-step-icon" />
            </div>
            <label className="setting-toggle">
              <span>
                <strong>לשאול לפני העלאה</strong>
                <small>האורח מאשר תצוגה מקדימה לפני השליחה</small>
              </span>
              <input
                type="checkbox"
                checked={form.confirmBeforeUpload}
                onChange={(e) =>
                  update("confirmBeforeUpload", e.target.checked)
                }
              />
              <i />
            </label>
            <label className="setting-toggle">
              <span>
                <strong>כמה תמונות בבת אחת</strong>
                <small>בחירה מרובה מהגלריה של הטלפון</small>
              </span>
              <input
                type="checkbox"
                checked={form.allowMultipleUpload}
                onChange={(e) =>
                  update("allowMultipleUpload", e.target.checked)
                }
              />
              <i />
            </label>
            <div className="auto-publish-note">
              <Check />
              <span>
                <strong>התמונות מופיעות מיד בגלריה.</strong> אין שלב אישור ידני
                אחרי ההעלאה.
              </span>
            </div>
          </section>

          <label className="consent">
            <input
              type="checkbox"
              required
              checked={form.legalConsent}
              onChange={(e) => update("legalConsent", e.target.checked)}
            />
            <span>
              <strong>אישור אחרון לפני היצירה</strong>
              אני מאשר/ת שהשימוש במערכת באירוע נעשה בהתאם לדין ולהסכמות הנדרשות.
            </span>
          </label>

          {error && (
            <div className="notice error" role="alert">
              {error}
            </div>
          )}

          {!driveReady && (
            <div className="notice warning" role="status">
              חברו Google Drive בשלב 1 כדי להמשיך.
            </div>
          )}

          {driveReady && !form.legalConsent && (
            <div className="notice create-completion-note" role="status">
              נשאר רק לסמן את האישור האחרון כדי ליצור את האירוע.
            </div>
          )}

          <div className="form-actions create-actions">
            <Link className="button ghost create-cancel" to="/dashboard">
              ביטול
            </Link>
            <button
              className="button primary large"
              type="submit"
              disabled={!canSubmit}
            >
              {saving ? "יוצרים…" : "יצירת האירוע"} <ArrowLeft />
            </button>
          </div>
        </div>

        <aside
          className="preview-sticky create-preview"
          aria-label="תצוגה מקדימה"
        >
          <div className="create-preview-heading">
            <span>
              <Eye /> תצוגה חיה לאורחים
            </span>
            <button type="button" onClick={() => setPreviewOpen(true)}>
              מסך מלא
            </button>
          </div>
          <div className="create-preview-body">
            <div className="gx-preview-shell">
              <GuestExperience
                mode="preview"
                previewPhotos={false}
                theme={form.theme}
                title={form.title}
                coupleNames={form.coupleNames}
                eventDate={form.eventDate || null}
                backgroundUrl={previewUrl || undefined}
                uploadsOpen
                galleryEnabled
              />
            </div>
            <p>
              <Check /> זהו אותו מסך שייפתח אחרי סריקת ה־QR
            </p>
          </div>
        </aside>
      </form>

      {previewOpen && (
        <div
          className="create-preview-modal"
          role="dialog"
          aria-modal="true"
          aria-label="תצוגה מלאה של מסך האורחים"
        >
          <div className="create-preview-modal-bar">
            <span>
              <Eye /> תצוגה אמיתית של מסך האורחים
            </span>
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              aria-label="סגירת התצוגה"
            >
              <X />
            </button>
          </div>
          <div className="create-preview-modal-screen">
            <GuestExperience
              mode="live"
              theme={form.theme}
              title={form.title}
              coupleNames={form.coupleNames}
              eventDate={form.eventDate || null}
              backgroundUrl={previewUrl || undefined}
              uploadsOpen
              galleryEnabled
              photos={[]}
            />
          </div>
        </div>
      )}
    </main>
  );
}
