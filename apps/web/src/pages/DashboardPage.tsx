import {
  CalendarDays,
  Camera,
  ExternalLink,
  FolderPlus,
  HardDrive,
  Plus,
  QrCode,
  RefreshCw,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { EmptyState } from "../components/EmptyState";
import { useAuth } from "../hooks/useAuth";
import { api, ApiClientError } from "../services/api";
import { resolveTheme } from "../theme/themes";
import type { EventView } from "../types";

const statusText = {
  active: "פעיל",
  closed: "סגור",
  archived: "בארכיון",
  draft: "טיוטה",
};
const eventTypeText = {
  wedding: "חתונה",
  birthday: "יום הולדת",
  bar_mitzvah: "בר/בת מצווה",
  business: "אירוע עסקי",
  other: "אירוע",
};

export function DashboardPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventView[]>([]);
  const [drive, setDrive] = useState<{
    connected: boolean;
    googleAccountEmail: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [searchParams] = useSearchParams();

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [eventResult, driveResult] = await Promise.all([
        api.events(user),
        api.driveStatus(user),
      ]);
      setEvents(eventResult.events);
      setDrive(driveResult);
    } catch (reason) {
      setError(
        reason instanceof ApiClientError
          ? reason.message
          : "לא הצלחנו לטעון את האירועים",
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load, searchParams]);

  const connectDrive = async () => {
    if (!user) return;
    setConnecting(true);
    try {
      window.location.assign((await api.startDrive(user)).authorizationUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "החיבור נכשל");
      setConnecting(false);
    }
  };

  return (
    <main className="dashboard shell page-pad">
      <div className="page-title-row">
        <div>
          <span className="eyebrow">האזור האישי</span>
          <h1>
            שלום, {user?.displayName?.split(" ")[0] ?? "נעים לראות אותך"} 👋
          </h1>
          <p>מכאן יוצרים אירועים ושומרים כל רגע במקום שלו.</p>
        </div>
        <Link className="button primary" to="/dashboard/events/new">
          <Plus /> אירוע חדש
        </Link>
      </div>
      {searchParams.get("drive") === "connected" && (
        <div className="notice success" role="status">
          Google Drive חובר בהצלחה. אפשר ליצור אירוע חדש.
        </div>
      )}
      {error && (
        <div className="notice error" role="alert">
          {error}
          <button onClick={() => void load()}>
            <RefreshCw /> נסו שוב
          </button>
        </div>
      )}
      <section
        className={`drive-banner ${drive?.connected ? "connected" : ""}`}
      >
        <span className="drive-icon">
          <HardDrive />
        </span>
        <div>
          <h2>
            {drive?.connected ? "Google Drive מחובר" : "חברו את Google Drive"}
          </h2>
          <p>
            {drive?.connected
              ? `התמונות יישמרו בחשבון ${drive.googleAccountEmail ?? "שחיברתם"}`
              : "נדרש חיבור נפרד ומאובטח כדי לשמור את התמונות בתיקייה שלכם."}
          </p>
        </div>
        {!drive?.connected && (
          <button
            className="button secondary"
            onClick={() => void connectDrive()}
            disabled={connecting}
          >
            {connecting ? "מתחברים…" : "חיבור Google Drive"}
          </button>
        )}
      </section>
      <section className="events-section">
        <div className="section-title-row">
          <h2>האירועים שלי</h2>
          <span>{events.length} מתוך 3 אירועים</span>
        </div>
        {loading ? (
          <div className="event-grid">
            {[1, 2, 3].map((item) => (
              <div className="event-card skeleton" key={item} />
            ))}
          </div>
        ) : events.length === 0 ? (
          <EmptyState
            icon={FolderPlus}
            title="האירוע הראשון מחכה לכם"
            action={
              <Link className="button primary" to="/dashboard/events/new">
                יצירת אירוע
              </Link>
            }
          >
            תוך כמה דקות יהיה לכם קישור ו־QR שאפשר לשתף.
          </EmptyState>
        ) : (
          <div className="event-grid">
            {events.map((event) => (
              <article className="event-card" key={event.id}>
                <div
                  className="event-card-top"
                  style={{
                    background: `linear-gradient(135deg, ${resolveTheme(event.theme).primary}25, #f3e5d8)`,
                  }}
                >
                  <span className={`status-pill ${event.status}`}>
                    {statusText[event.status]}
                  </span>
                  <span className="event-type">
                    {eventTypeText[event.eventType]}
                  </span>
                </div>
                <div className="event-card-body">
                  <h3>{event.title}</h3>
                  <p>
                    <CalendarDays />{" "}
                    {event.eventDate
                      ? new Intl.DateTimeFormat("he-IL", {
                          dateStyle: "long",
                        }).format(new Date(event.eventDate))
                      : "ללא תאריך"}
                  </p>
                  <p>
                    <Camera /> {event.photoCount} תמונות
                  </p>
                  <div className="event-actions">
                    <Link
                      className="button primary small"
                      to={`/dashboard/events/${event.id}`}
                    >
                      ניהול
                    </Link>
                    {event.publicUrl && (
                      <a
                        className="icon-button"
                        href={event.publicUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="פתיחת הגלריה"
                      >
                        <ExternalLink />
                      </a>
                    )}
                    <Link
                      className="icon-button"
                      to={`/dashboard/events/${event.id}#qr`}
                      aria-label="הצגת QR"
                    >
                      <QrCode />
                    </Link>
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
