# ארכיטקטורה והחלטות MVP

```text
GitHub Pages (HashRouter)
  ├─ Firebase Auth client
  ├─ Service Worker + IndexedDB upload queue
  └─ HTTPS → Cloudflare Worker
       ├─ Firebase JWT verification (Google JWK + Web Crypto)
       ├─ Firestore REST (service-account JWT)
       ├─ Google OAuth + AES-GCM token vault
       ├─ Google Drive API v3
       └─ KV: OAuth state + basic rate limiting

Firestore: users, events, events/{id}/photos
Private/denied: privateGoogleConnections, privateEventSecrets
Google Drive: originals + thumbnails
```

ה־Worker הוא trust boundary יחיד. אורחים אינם ניגשים ל־Firestore או ל־Drive, ובקשות מנהל מקבלות UID רק מ־Firebase ID token מאומת. קישור ציבורי מכיל token אקראי של 256 ביט; מסמך האירוע מכיל SHA‑256 בלבד.

הגלריה מבצעת polling כל 8 שניות. listener ציבורי של Firestore לא נבחר, משום ש־Rules אינן יכולות לאכוף בצורה נקייה token סודי שמגיע בקישור מבלי לפרסם projection שניתן לקרוא מחוץ ל־Worker. זו פשרה מודעת בין realtime כמעט מיידי לבין אבטחה ועלות.

הדפדפן יוצר thumbnail עד 2,048px ב־Canvas עם fallback בין ImageBitmap, HTMLImageElement, WebP ו־JPEG. פעולה זו גם מסירה EXIF/GPS מה־thumbnail; המקור נשמר byte-for-byte ללא שינוי. ב־HEIC התצוגה משתמשת בגרסה התואמת כאשר ניתן ליצור אותה, והמקור נשמר תמיד ב־Drive.

## עסקאות וכשלים

- כשל ביצירת אירוע מפעיל מחיקת best-effort של תיקיית האירוע.
- כשל Firestore לאחר upload מוחק best-effort את הקבצים שהועלו.
- יצירת photo ועדכון counters נעשים באותו Firestore Commit.
- מחיקת תמונה מוחקת קודם מ־Drive ואז מבצעת Commit של metadata/counters. retry בטוח כאשר Drive כבר מחזיר 404.

## מגבלות פלטפורמה

- GitHub Pages סטטי; לכן נבחר `HashRouter` ואין תלות ב־404 rewrite.
- בקשת upload עוברת כולה דרך Worker. קבצים מעל 5MB משתמשים ב־Drive resumable session; קבצים קטנים משתמשים ב־multipart כדי לחסוך round trip.
- תור IndexedDB ו־Service Worker מאפשרים להעלאה להמשיך בניווט או בסגירת טאב ולהתחדש לאחר ניתוק. Background Sync הוא progressive enhancement ואינו מובטח לאחר force-close של הדפדפן או מערכת ההפעלה.
- מגבלות בקשה, CPU ומכסות של Workers משתנות לפי תוכנית; 25MB נבחר מתחת למגבלת בקשת HTTP המתועדת, אך צריך לבצע בדיקת עומס לפני אירוע.
- OAuth consent, test users, redirect URI ו־authorized domains דורשים הגדרה ידנית.

תיעוד עדכני: [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Google Drive uploads](https://developers.google.com/workspace/drive/api/guides/manage-uploads), [Firebase Auth ID tokens](https://firebase.google.com/docs/auth/admin/verify-id-tokens).
