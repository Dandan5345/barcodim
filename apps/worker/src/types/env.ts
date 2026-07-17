export type Bindings = Omit<
  Env,
  | "FIREBASE_PROJECT_ID"
  | "GOOGLE_OAUTH_REDIRECT_URI"
  | "ALLOWED_ORIGINS"
  | "APP_PUBLIC_URL"
> & {
  FIREBASE_PROJECT_ID: string;
  GOOGLE_OAUTH_REDIRECT_URI: string;
  ALLOWED_ORIGINS: string;
  APP_PUBLIC_URL: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  TOKEN_ENCRYPTION_KEY: string;
  FIREBASE_SERVICE_ACCOUNT_CLIENT_EMAIL: string;
  FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY: string;
  TURNSTILE_SECRET_KEY?: string;
};

export interface Variables {
  requestId: string;
  authUser: AuthUser;
  firestore: FirestoreClient;
}

export type AppEnvironment = { Bindings: Bindings; Variables: Variables };
import type { FirestoreClient } from "../services/firestore";
import type { AuthUser } from "./models";
