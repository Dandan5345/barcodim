export const config = {
  firebase: {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "",
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "",
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "",
    appId: import.meta.env.VITE_FIREBASE_APP_ID ?? "",
  },
  workerUrl: (import.meta.env.VITE_WORKER_API_URL ?? "").replace(/\/$/, ""),
  appUrl: (import.meta.env.VITE_APP_BASE_URL ?? "").replace(/\/$/, ""),
  appCheckSiteKey: import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY ?? "",
};

export const firebaseConfigured = Object.values(config.firebase).every(Boolean);
