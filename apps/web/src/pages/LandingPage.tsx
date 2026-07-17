import {
  ArrowLeft,
  Camera,
  Check,
  Cloud,
  Heart,
  LockKeyhole,
  QrCode,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { Link } from "react-router-dom";

const steps = [
  {
    icon: Sparkles,
    number: "01",
    title: "יוצרים אירוע",
    text: "מתחברים, מחברים את Google Drive ומעצבים עמוד אירוע אישי.",
  },
  {
    icon: QrCode,
    number: "02",
    title: "מורידים QR",
    text: "מדפיסים על השולחנות, בהזמנה או ליד רחבת הריקודים.",
  },
  {
    icon: Camera,
    number: "03",
    title: "האורחים משתפים",
    text: "סורקים, מצלמים ומעלים — בלי אפליקציה ובלי הרשמה.",
  },
];

export function LandingPage() {
  return (
    <main>
      <section className="hero shell">
        <div className="hero-copy">
          <span className="eyebrow landing-kicker">
            <Heart size={15} fill="currentColor" />
            <b dir="ltr">Event Memories barcodim</b>
            <i>•</i>
            <span>זיכרונות מהאירוע</span>
          </span>
          <h1>
            כל הזיכרונות מהאירוע
            <br />
            <em>במקום אחד.</em>
          </h1>
          <p>
            גלריה משותפת וחגיגית שמחברת כל אורח לרגע. בלי להוריד אפליקציה,
            והתמונות נשמרות ישירות ב־Google Drive שלכם.
          </p>
          <div className="hero-actions">
            <Link className="button primary large" to="/dashboard/events/new">
              יצירת אירוע בחינם <ArrowLeft size={20} />
            </Link>
            <Link className="button secondary large" to="/login">
              כבר יש לי אירוע
            </Link>
          </div>
          <div className="trust-row">
            <span>
              <Check /> בלי כרטיס אשראי
            </span>
            <span>
              <Check /> בלי אפליקציה
            </span>
            <span>
              <Check /> עולה מיד לגלריה
            </span>
          </div>
        </div>
        <div className="hero-visual" aria-label="הדגמת גלריית אירוע">
          <div className="phone-card">
            <div className="phone-top">
              <span>9:41</span>
              <span>● ● ●</span>
            </div>
            <div className="event-demo-title glass-demo-title">
              <small>החתונה של</small>
              <strong>מאיה ועידו</strong>
              <span>י״ח בסיוון תשפ״ו</span>
            </div>
            <div className="demo-gallery">
              <div className="demo-photo photo-a" />
              <div className="demo-photo photo-b" />
              <div className="demo-photo photo-c" />
              <div className="demo-photo photo-d" />
            </div>
            <div className="demo-upload">
              <Upload size={18} /> העלאת רגע משלכם
            </div>
          </div>
          <div className="floating-qr">
            <QrCode size={62} />
            <span>סרקו ושתפו</span>
          </div>
          <div className="floating-toast">
            <Check size={18} /> התמונה נשמרה!
          </div>
        </div>
      </section>

      <section className="section steps-section">
        <div className="shell">
          <div className="section-heading">
            <span className="eyebrow">פשוט כמו לחייך למצלמה</span>
            <h2>שלושה צעדים, אלפי זיכרונות</h2>
          </div>
          <div className="steps-grid">
            {steps.map(({ icon: Icon, number, title, text }) => (
              <article className="step-card" key={number}>
                <span className="step-number">{number}</span>
                <span className="step-icon">
                  <Icon />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section privacy-highlight">
        <div className="shell split-section">
          <div>
            <span className="eyebrow">
              <ShieldCheck size={15} /> פרטיות שתוכננה מההתחלה
            </span>
            <h2>
              התמונות שלכם
              <br />
              נשארות שלכם.
            </h2>
            <p>
              הקבצים המקוריים לא נשמרים אצלנו. הם עוברים בצורה מאובטחת ישירות
              לתיקייה פרטית ב־Google Drive של בעל האירוע.
            </p>
            <ul className="feature-list">
              <li>
                <LockKeyhole /> תיקיית ה־Drive אינה ציבורית
              </li>
              <li>
                <Cloud /> מקור באיכות מלאה, ללא הקטנה
              </li>
              <li>
                <ShieldCheck /> סודות והרשאות נשארים בשרת המאובטח
              </li>
            </ul>
          </div>
          <div className="privacy-card">
            <div className="drive-orbit">
              <span className="orbit-item">
                <Camera />
              </span>
              <span className="drive-core">
                <Cloud size={38} />
              </span>
              <span className="orbit-item">
                <Heart />
              </span>
            </div>
            <strong>Google Drive שלכם</strong>
            <span>היעד היחיד לקבצים המקוריים</span>
          </div>
        </div>
      </section>

      <section className="section faq shell">
        <div className="section-heading">
          <span className="eyebrow">שאלות נפוצות</span>
          <h2>כל מה שכדאי לדעת</h2>
        </div>
        <div className="faq-grid">
          <details>
            <summary>האורחים צריכים להירשם?</summary>
            <p>לא. הם פשוט סורקים את ה־QR, בוחרים תמונה ומעלים.</p>
          </details>
          <details>
            <summary>איפה נשמרות התמונות?</summary>
            <p>
              הקבצים המקוריים נשמרים בתיקייה פרטית ב־Google Drive של בעל האירוע.
            </p>
          </details>
          <details>
            <summary>מתי תמונה מופיעה בגלריה?</summary>
            <p>
              מיד. ברגע שהאורח בוחר תמונה ההעלאה מתחילה, ובסיומה היא מופיעה
              באלבום החי ללא המתנה לאישור.
            </p>
          </details>
          <details>
            <summary>זה באמת בחינם?</summary>
            <p>גרסת ה־MVP פועלת במגבלות שימוש הוגנות וללא מערכת תשלום.</p>
          </details>
        </div>
      </section>

      <section className="cta-band">
        <div className="shell">
          <Heart size={30} fill="currentColor" />
          <h2>
            האירוע עובר מהר.
            <br />
            הזיכרונות לא חייבים.
          </h2>
          <Link className="button light large" to="/dashboard/events/new">
            יצירת גלריה לאירוע <ArrowLeft />
          </Link>
        </div>
      </section>
      <footer className="footer">
        <div className="shell footer-inner">
          <span>© 2026 Event Memories barcodim • זיכרונות מהאירוע</span>
          <div>
            <Link to="/privacy">פרטיות</Link>
            <Link to="/terms">תנאי שימוש</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
