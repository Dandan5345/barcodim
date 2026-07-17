# מגבלות ידועות וגרסה הבאה

## MVP נוכחי

- upload אינו resumable/chunked; כל קובץ הוא בקשת multipart אחת דרך Worker.
- gallery polling כל 8 שניות, לא SSE/WebSocket.
- pagination API מחזיר כרגע עד 100 תמונות ציבוריות ועד 200 תמונות במנהל.
- HEIC נשמר במקור, אך thumbnail מוצג רק אם הדפדפן הצליח לפענח אותו; אין המרת HEIC בשרת.
- preview גדול משתמש במקור כאשר אין גרסת preview נפרדת.
- rate limit על KV הוא basic ובעל consistency eventual; הוא אינו תחליף ל־Cloudflare Rate Limiting/DO תחת עומס עוין.
- DELETE event מעביר לארכיון וסוגר גישה; הוא אינו מוחק רקורסיבית את תיקיית Drive ואת כל מסמכי התמונות.
- אין מנגנון reconciliation מתוזמן לקבצים יתומים; יש rollback best-effort בזמן הבקשה.
- אין cover upload ב־MVP, אף שה־schema מוכן ל־cover ID.
- לא בוצעה בדיקת end-to-end מול credentials אמיתיים בתוך repository זה.

## השיפורים הבאים

1. resumable upload מתווך ב־Worker עם upload sessions ו־chunk retry.
2. Queue/Workflow ל־reconciliation ולניקוי orphaned files.
3. preview נוסף 1600–2000px ו־HEIC conversion אמין.
4. pagination עם cursors ו־SSE מאומת לעדכונים חיים.
5. Turnstile מלא עם widget, feature flag ומדדי abuse.
6. מחיקת אירוע רקורסיבית עם soft-delete, grace period ו־audit log.
7. localization לאנגלית ומבנה i18n מלא.
8. בדיקות Playwright במכשירים ושירותי Drive/Firebase mock מלאים.
