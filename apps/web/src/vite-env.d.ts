/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_WORKER_API_URL?: string;
  readonly VITE_APP_BASE_URL?: string;
  readonly VITE_FIREBASE_APP_CHECK_SITE_KEY?: string;
}
