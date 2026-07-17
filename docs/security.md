# ביקורת אבטחה

## גבולות והרשאות

- Firebase login ו־Google Drive consent הן זרימות נפרדות.
- scope יחיד ל־Drive: `https://www.googleapis.com/auth/drive.file`.
- JWT נבדק מול JWK של Google: RS256, חתימה, `iss`, `aud`, `exp`, `iat`, `sub`.
- service-account private key, OAuth secret ומפתח ההצפנה קיימים רק כ־Worker secrets.
- refresh token מוצפן AES‑GCM עם IV אקראי ומאוחסן ב־`privateGoogleConnections`.
- public token נשמר כ־hash במסמך האירוע וכעותק מוצפן ב־`privateEventSecrets` לצורך שחזור קישור לבעלים.
- שני הנתיבים הפרטיים חסומים ב־Rules ללא חריגים; backend service account עוקף Rules כמתוכנן.

## קבצים ו־API

- שם הקובץ ב־Drive אקראי; השם המקורי מנוקה ונשמר כ־metadata בלבד.
- MIME מהדפדפן אינו מספיק: נבדקים magic bytes של JPEG, PNG, WebP ו־HEIC/HEIF.
- אין Base64, Firebase Storage או קישור Drive ציבורי.
- proxy מחזיר רק תמונה approved + visible ומכבד `allowDownloads`.
- CORS מאפשר רשימת origins מדויקת בלבד.
- שגיאות production אינן כוללות stack trace, token או Authorization header.
- טקסט אורחים מוגבל באורך ומוצג כ־React text, ללא HTML.

## לפני production

1. החלפת כל placeholders ובדיקת `git grep` לסודות.
2. מפתח AES של 32 bytes base64url והליך rotation מתועד.
3. יצירת KV production אמיתי והחלפת ID הדמה.
4. הפעלת Turnstile רק לאחר הגדרת site key + Worker secret.
5. בדיקת CORS מול כתובת Pages המדויקת והסרת localhost בפרודקשן.
6. הפעלת App Check כהגנה משלימה, לא במקום Rules.
7. הגדרת log retention מינימלי ובדיקה שאין PII מיותר.

## תוצאות self-review

- אין secret ב־frontend.
- אין endpoint פרטי ללא אימות (למעט callback ו־health במכוון).
- אין UID מה־body המשמש להרשאה.
- אי אפשר להציג pending/rejected דרך ה־proxy.
- Drive file IDs מוסרים מכל DTO ציבורי ומ־DTO המנהל.
- אין `allow read, write: if true`.
