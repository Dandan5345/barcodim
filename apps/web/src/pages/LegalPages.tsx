function LegalLayout({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="legal-page shell">
      <span className="eyebrow">Event Memories barcodim</span>
      <h1>{title}</h1>
      <div className="legal-content">{children}</div>
      <p className="legal-disclaimer">
        זהו נוסח ראשוני למוצר ניסיוני ואינו ייעוץ משפטי. לפני השקה מסחרית נדרשת
        בדיקה משפטית מקצועית.
      </p>
    </main>
  );
}

export function PrivacyPage() {
  return (
    <LegalLayout title="מדיניות פרטיות">
      <h2>איך המערכת עובדת</h2>
      <p>
        בעל האירוע מחבר תיקייה ב־Google Drive. התמונות המקוריות שאורחים מעלים
        נשמרות בחשבון ה־Drive שלו ולא באחסון תמונות של Event Memories barcodim.
      </p>
      <h2>איזה מידע נשמר</h2>
      <p>
        ב־Firestore נשמרים פרטי חשבון בסיסיים, הגדרות אירועים ו־metadata טכני של
        התמונות. הרשאת Drive נשמרת מוצפנת במסלול שאינו נגיש לדפדפן.
      </p>
      <h2>שימוש בתמונות</h2>
      <p>
        איננו מוכרים מידע ואיננו משתמשים בתמונות לאימון בינה מלאכותית. התמונות
        מוצגות רק דרך קישור האירוע ובכפוף להגדרות בעל האירוע.
      </p>
      <h2>אחריות והסכמה</h2>
      <p>
        האורחים מעלים תמונות מרצונם. בעל האירוע אחראי לקבלת ההסכמות הנדרשות לפי
        דין. ניתן לסגור אירוע ולנתק את Google Drive.
      </p>
    </LegalLayout>
  );
}

export function TermsPage() {
  return (
    <LegalLayout title="תנאי שימוש">
      <h2>השירות</h2>
      <p>
        השירות מספק כלי ליצירת גלריה משותפת. גרסת ה־MVP ניתנת ללא תשלום ובכפוף
        למגבלות שימוש הוגן, זמינות מכסות Google ו־Cloudflare, ועד שלושה אירועים
        פעילים למשתמש.
      </p>
      <h2>תוכן האירוע</h2>
      <p>
        בעל האירוע אחראי לתוכן, להרשאות ולשימוש בקבצים. אין להעלות תוכן בלתי
        חוקי, פוגעני או קובץ שאינו תמונה.
      </p>
      <h2>זמינות</h2>
      <p>
        אין התחייבות לזמינות ללא הפסקה. מומלץ לשמור גיבוי ולבדוק את המערכת לפני
        האירוע.
      </p>
    </LegalLayout>
  );
}
