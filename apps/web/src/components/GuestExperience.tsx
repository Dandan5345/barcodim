import {
  Camera,
  Heart,
  Image as ImageIcon,
  Images,
  Share2,
  Trash2,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  resolveTheme,
  themeClassName,
  themeVars,
  type EventTheme,
} from "../theme/themes";

export interface GuestPhoto {
  id: string;
  src?: string | undefined;
  mine?: boolean | undefined;
  failed?: boolean | undefined;
}

export interface GuestExperienceProps {
  theme: EventTheme | undefined;
  mode: "live" | "preview";
  previewPhotos?: boolean | undefined;
  title: string;
  coupleNames?: string | undefined;
  eventDate?: string | null | undefined;
  backgroundUrl?: string | undefined;
  uploadsOpen: boolean;
  galleryEnabled: boolean;
  photos?: GuestPhoto[] | undefined;
  onCamera?: (() => void) | undefined;
  onGallery?: (() => void) | undefined;
  onShare?: (() => void) | undefined;
  onSelectPhoto?: ((index: number) => void) | undefined;
  onPhotoError?: ((photo: GuestPhoto) => void) | undefined;
  onDeletePhoto?: ((photo: GuestPhoto) => void) | undefined;
  showFilter?: boolean | undefined;
  filter?: "all" | "mine" | undefined;
  onFilterChange?: ((value: "all" | "mine") => void) | undefined;
  uploadsSlot?: ReactNode | undefined;
  children?: ReactNode | undefined;
}

const SAMPLE_PHOTOS: GuestPhoto[] = Array.from({ length: 6 }, (_, index) => ({
  id: `sample-${index}`,
}));

function formatDate(date: string | null | undefined, style: "full" | "long") {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("he-IL", { dateStyle: style }).format(parsed);
}

export function GuestExperience(props: GuestExperienceProps) {
  const {
    theme,
    mode,
    previewPhotos = true,
    title,
    coupleNames,
    eventDate,
    backgroundUrl,
    uploadsOpen,
    galleryEnabled,
    onCamera,
    onGallery,
    onShare,
    onSelectPhoto,
    onPhotoError,
    onDeletePhoto,
    showFilter,
    filter = "all",
    onFilterChange,
    uploadsSlot,
    children,
  } = props;
  const preview = mode === "preview";
  const resolved = resolveTheme(theme);
  const photos =
    preview && previewPhotos ? SAMPLE_PHOTOS : (props.photos ?? []);

  return (
    <div
      className={themeClassName(
        resolved,
        `${preview ? "gx-embed" : "gx-live"} ${backgroundUrl ? "has-bg" : ""}`,
      )}
      data-layout={resolved.layout}
      style={themeVars(resolved)}
      dir="rtl"
    >
      <div
        className="gx-backdrop"
        style={
          backgroundUrl
            ? { backgroundImage: `url(${backgroundUrl})` }
            : undefined
        }
      />
      <div className="gx-overlay" />

      <header className="gx-topbar">
        <span className="gx-logo">
          <Heart fill="currentColor" />
          Event Memories <em>barcodim</em>
        </span>
        <button
          type="button"
          className="gx-share"
          aria-label="שיתוף הקישור"
          onClick={preview ? undefined : onShare}
        >
          <Share2 />
        </button>
      </header>

      <div className="gx-stage">
        <section className="gx-welcome">
          <small>ברוכים הבאים לאירוע של</small>
          <h1>{coupleNames || title || "האירוע שלכם"}</h1>
          <p>{formatDate(eventDate, "full") || "התאריך שלכם"}</p>
        </section>

        {uploadsOpen ? (
          <div className="gx-actions" aria-label="בחירת מקור התמונה">
            <button
              type="button"
              className="gx-action"
              onClick={preview ? undefined : onCamera}
            >
              <span className="gx-ico">
                <Camera />
              </span>
              <strong>פתיחת מצלמה</strong>
              <span className="gx-sub">צלמו והעלו מיד</span>
            </button>
            <button
              type="button"
              className="gx-action secondary"
              onClick={preview ? undefined : onGallery}
            >
              <span className="gx-ico">
                <Images />
              </span>
              <strong>בחירה מהגלריה</strong>
              <span className="gx-sub">אפשר לבחור כמה תמונות</span>
            </button>
          </div>
        ) : (
          <div className="gx-empty">
            <Heart />
            <h3>העלאת התמונות הסתיימה</h3>
            <p>תודה לכל מי ששיתף איתנו רגעים.</p>
          </div>
        )}

        {uploadsSlot}

        {showFilter && (
          <div className="gx-filter" role="tablist">
            <button
              type="button"
              className={filter === "all" ? "active" : ""}
              onClick={() => onFilterChange?.("all")}
            >
              כל התמונות
            </button>
            <button
              type="button"
              className={filter === "mine" ? "active" : ""}
              onClick={() => onFilterChange?.("mine")}
            >
              התמונות שלי
            </button>
          </div>
        )}

        <section>
          <div className="gx-gallery-head">
            <h2>{filter === "mine" ? "התמונות שלי" : "האלבום החי"}</h2>
            <span>{photos.length} תמונות</span>
          </div>
          {!galleryEnabled ? (
            <div className="gx-empty">
              <ImageIcon />
              <h3>הגלריה סגורה כרגע</h3>
            </div>
          ) : photos.length === 0 ? (
            <div className="gx-empty">
              <Camera />
              <h3>
                {filter === "mine"
                  ? "עוד לא העליתם תמונות"
                  : "התמונה הראשונה מחכה לכם"}
              </h3>
              <p>כל תמונה מופיעה כאן מיד אחרי ההעלאה.</p>
            </div>
          ) : (
            <div className="gx-gallery">
              {photos.map((photo, index) => (
                <div
                  className={`gx-tile ${preview ? "gx-sample" : ""}`}
                  key={photo.id}
                  role={preview ? undefined : "button"}
                  tabIndex={preview ? undefined : 0}
                  onClick={preview ? undefined : () => onSelectPhoto?.(index)}
                  onKeyDown={
                    preview
                      ? undefined
                      : (event) => {
                          if (event.key === "Enter" || event.key === " ")
                            onSelectPhoto?.(index);
                        }
                  }
                >
                  {!preview && photo.mine && onDeletePhoto && (
                    <button
                      type="button"
                      className="gx-tile-delete"
                      aria-label="מחיקת התמונה שלי"
                      onClick={(event) => {
                        event.stopPropagation();
                        onDeletePhoto(photo);
                      }}
                    >
                      <Trash2 />
                    </button>
                  )}
                  {!preview &&
                    (photo.failed ? (
                      <div className="gx-tile-placeholder">
                        <ImageIcon />
                      </div>
                    ) : (
                      photo.src && (
                        <img
                          src={photo.src}
                          loading="lazy"
                          alt="תמונה מהאירוע"
                          onError={() => onPhotoError?.(photo)}
                        />
                      )
                    ))}
                  {!preview && photo.mine && (
                    <span className="gx-mine-badge">שלי</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {children}
      </div>

      <footer className="gx-footer">
        <Heart fill="currentColor" /> Event Memories barcodim • זיכרונות מהאירוע
      </footer>
    </div>
  );
}
