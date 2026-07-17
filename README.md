# Event Memories

מערכת RTL מלאה ליצירת גלריית תמונות משותפת לאירוע. בעל האירוע מתחבר עם Firebase Auth, מחבר Google Drive בהרשאת `drive.file`, יוצר אירוע ומקבל קישור ו־QR. אורחים מעלים תמונות ללא חשבון; המקור וה־thumbnail נשמרים ב־Drive של בעל האירוע, ו־Firestore מכיל metadata בלבד.

## מה כבר עובד

- React + Vite + TypeScript strict, רספונסיבי ו־mobile first.
- התחברות Google דרך Firebase עם persistence, popup ו־redirect fallback.
- OAuth נפרד ל־Drive עם state, PKCE ו־refresh token מוצפן AES‑GCM.
- יצירת תיקיות `Event Memories / event / originals + thumbnails`.
- קישור ציבורי עם token אקראי; ב־Firestore נשמר hash בלבד והעתק מוצפן נמצא בנתיב חסום.
- העלאת מקור + thumbnail, magic-byte validation, מגבלות גודל ו־rate limiting.
- גלריה דרך Worker proxy, moderation, הסתרה ומחיקה מ־Drive.
- QR כ־PNG/SVG וגרסת A4 להדפסה.
- Firestore Rules סגורים ובדיקות Emulator.
- GitHub Actions לבדיקות ולפריסת GitHub Pages.

## התחלה מקומית

דרישות: Node 22 LTS ו־Java 21 לבדיקות Rules.

```bash
npm install
cp .env.example apps/web/.env.local
cp apps/worker/.dev.vars.example apps/worker/.dev.vars
npm run dev
```

פקודות:

```bash
npm run dev
npm run dev:web
npm run dev:worker
npm run lint
npm run typecheck
npm run test
npm run test:rules
npm run build
```

אל תכניסו ערכים אמיתיים ל־`.env.example`, ל־`wrangler.jsonc` או ל־Git. קובצי `.env`, `.dev.vars` וטיפוסי Wrangler שנוצרים מקומית מוחרגים.

## סדר ההגדרה

1. [הגדרת Firebase](docs/setup-firebase.md)
2. [Google OAuth ו־Drive](docs/setup-google-oauth.md)
3. [Cloudflare Worker](docs/setup-cloudflare.md)
4. [GitHub Pages](docs/deploy-github-pages.md)
5. [בדיקות לפני אירוע](docs/testing-checklist.md)

מסמכים נוספים: [ארכיטקטורה](docs/architecture.md), [אבטחה](docs/security.md), [מגבלות ושיפורים](docs/known-limitations.md).

## מגבלות חינם שנאכפות

- 3 אירועים פעילים למשתמש.
- 2,000 תמונות לאירוע.
- 25MB לתמונה.
- עד 10 קבצים שנבחרים בסבב בדפדפן; כל קובץ נשלח בבקשה נפרדת.
- 10 העלאות לדקה לכל IP hash ואירוע (KV, rate limit בסיסי).

אין הבטחה ל״ללא הגבלה״. מכסות Firebase, Google Drive ו־Cloudflare עדיין חלות ועשויות להשתנות.
