# הקמת Firebase

1. פתחו Firebase Console ובחרו **Add project**. רשמו את Project ID; מומלץ לבחור את אותו Google Cloud project שישמש ל־Drive.
2. במסך Project settings לחצו **Add app → Web**. העתיקו `apiKey`, `authDomain`, `projectId`, `appId` ל־Repository Variables ב־GitHub ול־`apps/web/.env.local` המקומי.
3. עברו ל־Authentication → Sign-in method → Google → Enable. הגדירו support email.
4. ב־Authentication → Settings → Authorized domains הוסיפו `USERNAME.github.io` וכל custom domain עתידי. `localhost` מיועד לפיתוח בלבד.
5. עברו ל־Firestore Database → Create database → Production mode. בחרו region קרוב למשתמשים; אי אפשר לשנות region לאחר מכן.
6. העתיקו `.firebaserc.example` ל־`.firebaserc`, החליפו Project ID ופרסו:

```bash
npx firebase login
npx firebase deploy --only firestore:rules,firestore:indexes
```

7. ב־Google Cloud Console → IAM & Admin → Service Accounts בחרו service account ייעודי ל־Worker. תנו רק הרשאה שמאפשרת גישה ל־Firestore (למשל Cloud Datastore User), צרו JSON key פעם אחת ושמרו את `client_email` וה־`private_key` כ־Worker secrets. אל תכניסו את JSON ל־repository.
8. אופציונלי: App Check → Web app → reCAPTCHA v3, הוסיפו את domain והגדירו `VITE_FIREBASE_APP_CHECK_SITE_KEY`. הפעילו enforcement רק לאחר בדיקה. App Check אינו מחליף Rules או JWT verification.

## בדיקות Rules

```bash
npm run test:rules
```

נדרש Java 21. ב־macOS עם Android Studio ניתן להגדיר זמנית `JAVA_HOME` ל־JBR של Android Studio.
