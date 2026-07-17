# פריסת GitHub Pages

1. צרו repository ודחפו את התיקייה הזו לענף `main`.
2. Settings → Pages → Source: **GitHub Actions**.
3. Settings → Secrets and variables → Actions → Variables, צרו:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_WORKER_API_URL`
   - `VITE_APP_BASE_URL` (למשל `https://USER.github.io/barcodim`)
   - `VITE_FIREBASE_APP_CHECK_SITE_KEY` (אופציונלי)
4. הריצו את workflow **Test and deploy GitHub Pages** או דחפו ל־main.
5. בדקו שה־workflow השלים verify, build ו־deploy.
6. הוסיפו `USER.github.io` ל־Firebase Authorized domains ואת origin `https://USER.github.io` ל־Worker CORS.

ה־workflow מגדיר Vite base לפי שם ה־repository. הניווט משתמש ב־HashRouter, ולכן קישור אירוע נראה כך:

```text
https://USER.github.io/REPOSITORY/#/e/event-ab12cd34?t=TOKEN
```

אין צורך ב־`404.html`. source maps כבויים ב־production. ערכי Firebase Web config הם configuration ציבורי, אך עדיין נשמרים כ־Repository Variables לניהול מסודר; האבטחה נשענת על Rules ו־backend verification.
