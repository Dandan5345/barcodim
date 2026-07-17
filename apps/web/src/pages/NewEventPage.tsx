import {
  ArrowLeft,
  Calendar,
  Check,
  Cloud,
  Eye,
  Heart,
  ImagePlus,
  ShieldCheck,
  Sparkles,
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

  return (
    <main className="shell page-pad create-page create-page-v2">
      <div className="breadcrumb">
        <Link to="/dashboard">האירועים שלי</Link>
        <ArrowLeft /> אירוע חדש
      </div>
      <div className="page-title-row create-title-v2">
        <div>
          <span className="eyebrow">
            <Sparkles /> הגלריה שלכם
          </span>
          <h1>יוצרים מקום יפה לכל הרגעים</h1>
          <p>מגדירים אירוע, בוחרים עיצוב ומקבלים QR מוכן לשיתוף.</p>
        </div>
      </div>

      <form className="create-layout" onSubmit={(event) => void submit(event)}>
        <div className="form-stack">
          <section
            className={`drive-connect-card ${drive?.connected ? "connected" : ""}`}
          >
            <span className="drive-connect-icon">
              {drive?.connected ? <Check /> : <Cloud />}
            </span>
            <div>
              <h2>
                {drive?.connected ? "Google Drive מחובר" : "חיבור Google Drive"}
              </h2>
              <p>
                {drive?.connected
                  ? `התמונות יישמרו ישירות ב־${drive.googleAccountEmail ?? "Drive שלכם"}`
                  : "כדי ליצור אירוע, חברו את החשבון שבו תרצו לשמור את כל התמונות המקוריות."}
              </p>
            </div>
            {drive && !drive.connected && (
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

          <section className="form-card glass-form-card">
            <div className="form-card-title">
              <Heart />
              <div>
                <h2>פרטי האירוע</h2>
                <p>מה האורחים יראו כשהם יסרקו את ה־QR</p>
              </div>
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
          </section>

          <section className="form-card glass-form-card">
            <div className="form-card-title">
              <ImagePlus />
              <div>
                <h2>תמונת רקע</h2>
                <p>תמונה של הזוג, המשפחה או המקום תיצור כניסה אישית לאירוע</p>
              </div>
            </div>
            <label
              className={`background-picker ${previewUrl ? "has-image" : ""}`}
            >
              {previewUrl ? (
                <img src={previewUrl} alt="תצוגה מקדימה של הרקע" />
              ) : (
                <span>
                  <ImagePlus />
                  <strong>בחירת תמונת רקע</strong>
                  <small>JPG, PNG או WebP • התמונה תותאם למסך</small>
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

          <section className="form-card glass-form-card">
            <ThemeStudio value={form.theme} onChange={updateTheme} />
          </section>

          <section className="form-card glass-form-card">
            <div className="form-card-title">
              <ShieldCheck />
              <div>
                <h2>הגדרות העלאה</h2>
                <p>שליטה על חוויית ההעלאה של האורחים</p>
              </div>
            </div>
            <label className="setting-toggle">
              <span>
                <strong>לשאול לפני העלאת תמונה</strong>
                <small>
                  האורח יראה תצוגה מקדימה של התמונות שבחר ויאשר לפני השליחה
                </small>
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
                <strong>אפשר בחירת כמה תמונות בבת אחת</strong>
                <small>האורח יוכל להעלות מספר תמונות מהגלריה בבחירה אחת</small>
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
          </section>

          <div className="auto-publish-note">
            <Check />
            <span>
              <strong>התמונות יופיעו מיד.</strong> אין שלב אישור—כל אורח בוחר
              תמונה והיא עולה ישר לגלריה.
            </span>
          </div>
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
          <div className="form-actions">
            <Link className="button ghost" to="/dashboard">
              ביטול
            </Link>
            <button
              className="button primary large"
              type="submit"
              disabled={saving || !form.legalConsent || !drive?.connected}
            >
              {saving ? "יוצרים את האירוע…" : "יצירת האירוע"} <ArrowLeft />
            </button>
          </div>
        </div>

        <aside className="preview-sticky">
          <div className="preview-label">
            <Eye /> תצוגה מקדימה לאורחים
          </div>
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
            <Check /> כך ייראה המסך בדיוק אחרי סריקת ה־QR
          </p>
        </aside>
      </form>
    </main>
  );
}
