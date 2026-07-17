import {
  ArrowLeft,
  Calendar,
  Check,
  Eye,
  Heart,
  Image,
  Palette,
  Settings2,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { api, ApiClientError } from "../services/api";

interface FormState {
  title: string;
  coupleNames: string;
  eventType: string;
  eventDate: string;
  moderationEnabled: boolean;
  allowGuestNames: boolean;
  allowGuestCaptions: boolean;
  allowMultipleUpload: boolean;
  allowDownloads: boolean;
  maxFileSizeMb: number;
  maxFilesPerUpload: number;
  primaryColor: string;
  legalConsent: boolean;
}

const initial: FormState = {
  title: "",
  coupleNames: "",
  eventType: "wedding",
  eventDate: "",
  moderationEnabled: false,
  allowGuestNames: true,
  allowGuestCaptions: true,
  allowMultipleUpload: true,
  allowDownloads: false,
  maxFileSizeMb: 25,
  maxFilesPerUpload: 10,
  primaryColor: "#9b6b63",
  legalConsent: false,
};

export function NewEventPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setSaving(true);
    setError(null);
    try {
      const result = await api.createEvent(user, {
        ...form,
        eventDate: form.eventDate || null,
        coupleNames: form.coupleNames || undefined,
      });
      void navigate(`/dashboard/events/${result.event.id}`, {
        replace: true,
        state: { created: true },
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
    <main className="shell page-pad create-page">
      <div className="breadcrumb">
        <Link to="/dashboard">האירועים שלי</Link>
        <ArrowLeft /> אירוע חדש
      </div>
      <div className="page-title-row">
        <div>
          <span className="eyebrow">אירוע חדש</span>
          <h1>בואו ניצור משהו בלתי נשכח</h1>
          <p>כל ההגדרות ניתנות לשינוי גם בהמשך.</p>
        </div>
      </div>
      <form className="create-layout" onSubmit={(event) => void submit(event)}>
        <div className="form-stack">
          <section className="form-card">
            <div className="form-card-title">
              <Heart />
              <div>
                <h2>פרטי האירוע</h2>
                <p>השם והפרטים שיופיעו לאורחים</p>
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
          <section className="form-card">
            <div className="form-card-title">
              <Settings2 />
              <div>
                <h2>הגדרות גלריה</h2>
                <p>בחרו איך התמונות ייכנסו לאירוע</p>
              </div>
            </div>
            <Toggle
              checked={form.moderationEnabled}
              onChange={(v) => update("moderationEnabled", v)}
              title="אישור תמונות לפני הצגה"
              text="תמונות ימתינו לאישור שלכם"
            />
            <Toggle
              checked={form.allowGuestNames}
              onChange={(v) => update("allowGuestNames", v)}
              title="הוספת שם האורח"
              text="אורחים יוכלו להזדהות לצד התמונה"
            />
            <Toggle
              checked={form.allowGuestCaptions}
              onChange={(v) => update("allowGuestCaptions", v)}
              title="כיתוב לתמונה"
              text="אורחים יוכלו לצרף כמה מילים"
            />
            <Toggle
              checked={form.allowMultipleUpload}
              onChange={(v) => update("allowMultipleUpload", v)}
              title="בחירת מספר תמונות"
              text="עד 10 תמונות בכל סבב"
            />
          </section>
          <section className="form-card">
            <div className="form-card-title">
              <Palette />
              <div>
                <h2>מראה האירוע</h2>
                <p>בחרו צבע שיוביל את עמוד הגלריה</p>
              </div>
            </div>
            <label>
              צבע ראשי
              <div className="color-row">
                <input
                  type="color"
                  value={form.primaryColor}
                  onChange={(e) => update("primaryColor", e.target.value)}
                />
                <span>{form.primaryColor}</span>
              </div>
            </label>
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
          <div className="form-actions">
            <Link className="button ghost" to="/dashboard">
              ביטול
            </Link>
            <button
              className="button primary large"
              type="submit"
              disabled={saving || !form.legalConsent}
            >
              {saving ? "יוצרים תיקיות וקישור…" : "יצירת האירוע"} <ArrowLeft />
            </button>
          </div>
        </div>
        <aside className="preview-sticky">
          <div className="preview-label">
            <Eye /> תצוגה מקדימה
          </div>
          <div
            className="event-preview"
            style={
              { "--event-color": form.primaryColor } as React.CSSProperties
            }
          >
            <div className="preview-cover">
              <Image />
            </div>
            <small>ברוכים הבאים לאירוע של</small>
            <h2>{form.coupleNames || form.title || "האירוע שלכם"}</h2>
            <span>
              {form.eventDate
                ? new Intl.DateTimeFormat("he-IL", {
                    dateStyle: "long",
                  }).format(new Date(form.eventDate))
                : "התאריך שלכם"}
            </span>
            <button type="button">
              <Image /> צלמו והעלו תמונה
            </button>
            <div className="preview-thumbs">
              <i />
              <i />
              <i />
            </div>
          </div>
          <p>
            <Check /> ניתן לשנות הכול גם אחרי היצירה
          </p>
        </aside>
      </form>
    </main>
  );
}

function Toggle({
  checked,
  onChange,
  title,
  text,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  title: string;
  text: string;
}) {
  return (
    <label className="toggle-row">
      <span>
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <i aria-hidden="true" />
    </label>
  );
}
