# מגבלות ידועות וגרסה הבאה

## MVP נוכחי

- המקור עובר מהדפדפן דרך ה־Worker; אחרי שהבקשה הגיעה ל־Worker, קבצים מעל 5MB משתמשים ב־Google Drive resumable session עם חידוש לאחר הפרעה.
- gallery polling כל 8 שניות, לא SSE/WebSocket.
- pagination API מחזיר כרגע עד 100 תמונות ציבוריות ועד 200 תמונות במנהל.
- HEIC נשמר במקור. יצירת thumbnail כוללת fallback למנוע התמונה של הדפדפן, אך אין עדיין decoder שרתי למכשיר שלא יודע לפענח HEIC כלל.
- preview גדול משתמש במקור באיכות מלאה בפורמטים נתמכים, וב־thumbnail תואם עבור HEIC/HEIF.
- Service Worker ו־IndexedDB ממשיכים ומחדשים העלאות ככל שהדפדפן מאפשר. force-close של הדפדפן או של מערכת ההפעלה עשוי להשהות את התור עד לפתיחה הבאה.
- rate limit על KV הוא basic ובעל consistency eventual; הוא אינו תחליף ל־Cloudflare Rate Limiting/DO תחת עומס עוין.
- DELETE event מעביר לארכיון וסוגר גישה; הוא אינו מוחק רקורסיבית את תיקיית Drive ואת כל מסמכי התמונות.
- אין מנגנון reconciliation מתוזמן לקבצים יתומים; יש rollback best-effort בזמן הבקשה.
- אין cover upload ב־MVP, אף שה־schema מוכן ל־cover ID.
- לא בוצעה בדיקת end-to-end מול credentials אמיתיים בתוך repository זה.

## השיפורים הבאים

1. Queue/Workflow שרתי ל־reconciliation ולניקוי orphaned files.
2. המרת HEIC שרתית עבור דפדפנים שאינם מפענחים את הפורמט.
3. אחסון staging זמני ב־R2 להמשך העלאה גם לאחר force-close מלא במכשירים ללא Background Sync.
4. pagination עם cursors ו־SSE מאומת לעדכונים חיים.
5. Turnstile מלא עם widget, feature flag ומדדי abuse.
6. מחיקת אירוע רקורסיבית עם soft-delete, grace period ו־audit log.
7. localization לאנגלית ומבנה i18n מלא.
8. בדיקות Playwright במכשירים ושירותי Drive/Firebase mock מלאים.
