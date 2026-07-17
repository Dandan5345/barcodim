# Google OAuth ו־Drive API

1. ב־Google Cloud Console בחרו את הפרויקט של Firebase.
2. APIs & Services → Library → חפשו **Google Drive API** → Enable.
3. Google Auth Platform / OAuth consent screen:
   - App name: Event Memories.
   - support email ו־developer contact.
   - הוסיפו home page, privacy ו־terms מכתובות GitHub Pages.
   - Authorized domains: `github.io` ו־domain מותאם אם קיים.
4. Data Access / Scopes: הוסיפו רק `https://www.googleapis.com/auth/drive.file`. אל תוסיפו `drive` או `drive.readonly`.
5. Audience: בזמן Testing הוסיפו את חשבונות הבדיקה. לפני שימוש ציבורי בדקו את דרישות הפרסום/אימות שמוצגות בקונסולה; הדרישות משתנות לפי סוג המשתמש וה־scope.
6. Clients → Create client → Web application.
7. Authorized redirect URI חייב להיות זהה בדיוק ל־Worker, למשל:
   `https://event-memories-api.ACCOUNT.workers.dev/api/drive/connect/callback`
8. שמרו Client ID ו־Client secret כ־Cloudflare secrets בלבד. הגדירו את אותה כתובת ב־`GOOGLE_OAUTH_REDIRECT_URI`.

המערכת מבקשת `access_type=offline`, `prompt=consent`, state חד־פעמי ו־PKCE. אם Google אינו מחזיר refresh token, נתקו את הרשאת האפליקציה בחשבון Google ונסו לחבר מחדש.
