# פריסת Cloudflare Worker

דרישות: חשבון Cloudflare ו־Wrangler 4.

```bash
npx wrangler login
cd apps/worker
npx wrangler kv namespace create RATE_LIMITS
```

העתיקו את ה־namespace ID שהתקבל אל `wrangler.jsonc` במקום 32 האפסים. הגדירו ב־`vars`:

- `FIREBASE_PROJECT_ID`
- `GOOGLE_OAUTH_REDIRECT_URI`
- `ALLOWED_ORIGINS` — כתובת Pages מלאה כ־origin, ללא path; בפיתוח אפשר רשימה מופרדת בפסיקים.
- `APP_PUBLIC_URL` — כתובת האתר כולל repository path, למשל `https://USER.github.io/barcodim`.

הגדירו secrets באופן אינטראקטיבי, לא בשורת הפקודה ולא ב־Git:

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put TOKEN_ENCRYPTION_KEY
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_CLIENT_EMAIL
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY
```

`TOKEN_ENCRYPTION_KEY` חייב להיות 32 bytes בקידוד base64url. שמרו עותק מאובטח; אובדן המפתח מונע פענוח refresh tokens ו־public links קיימים.

בדיקה ופריסה:

```bash
npx wrangler types
npx wrangler deploy --dry-run
npx wrangler deploy
curl https://YOUR_WORKER.workers.dev/api/health
```

ב־Cloudflare dashboard הפעילו Logs לפי הצורך. הקוד מדפיס רק request ID וקוד שגיאה בלתי צפויה. אל תוסיפו logging של request body או headers.

Turnstile הוא feature flag תפעולי: כאשר `TURNSTILE_SECRET_KEY` קיים, endpoint ההעלאה דורש token. אין להגדיר secret לפני הוספת widget ו־site key ב־frontend.
