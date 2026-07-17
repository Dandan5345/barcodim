import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  Cloud,
  Eye,
  Heart,
  ImagePlus,
  Palette,
  ShieldCheck,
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
        <p>ממלאים פרטים, בוחרים עיצוב — ומקבלים קישור ו־QR לשיתוף.</p>
        <ol className="create-progress" aria-label="שלבי יצירת אירוע">
          <li className={driveReady ? "done" : "active"}>
            <span>1</span> חיבור
          </li>
          <li className={driveReady && form.title.trim() ? "done" : driveReady ? "active" : ""}>
            <span>2</span> פרטים
          </li>
          <li className={driveReady && form.title.trim() ? "active" : ""}>
            <span>3</span> עיצוב
          </li>
        </ol>
      </header>

      <form className="create-layout" onSubmit={(event) => void submit(event)}>
        <div className="form-stack">
          <section
            className={`create-step drive-connect-card ${driveReady ? "connected" : ""}`}
          >
            <div className="create-step-head">
              <span className="create-step-num">1</span>
              <div>
                <h2>{driveReady ? "Google Drive מחובר" : "חיבור Google Drive"}</h2>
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

          <section className="form-card glass-form-card create-step">
            <div className="create-step-head">
              <span className="create-step-num">2</span>
              <div>
                <h2>פרטי האירוע</h2>
                <p>מה האורחים יראו אחרי סריקת ה־QR</p>
              </div>
              <Heart className="create-step-icon" />
            </div>
            <label>
              שם האירוע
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
                שמות בעלי השמחה
                <input
                  maxLength={120}
                  value={form.coupleNames}
                  onChange={(e) => update("coupleNames", e.target.value)}
                  placeholder="מאיה ועידו"
                  autoComplete="off"
                />
              </label>
              <label>
                סוג אירוע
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
              תאריך האירוע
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

          <section className="form-card glass-form-card create-step">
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

          <section className="form-card glass-form-card create-step">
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
                <strong>התמונות מופיעות מיד בגלריה.</strong> אין שלב אישור
                ידני אחרי ההעלאה.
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

        <aside className="preview-sticky create-preview">
          <details className="create-preview-fold">
            <summary>
              <Eye />
              <span>תצוגה מקדימה לאורחים</span>
              <ChevronDown className="create-preview-chevron" />
            </summary>
            <div className="create-preview-body">
              <div className="gx-preview-shell">
                <GuestExperience
                  mode="preview"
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
                <Check /> כך ייראה המסך אחרי סריקת ה־QR
              </p>
            </div>
          </details>
        </aside>
      </form>
    </main>
  );
}
