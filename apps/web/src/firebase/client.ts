import { getApp, getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
} from "firebase/auth";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { config, firebaseConfigured } from "../config";

const localPlaceholderConfig = {
  apiKey: "AIzaSy000000000000000000000000000000000",
  authDomain: "event-memories.invalid",
  projectId: "event-memories-local",
  appId: "event-memories-local",
};

const app = getApps().length
  ? getApp()
  : initializeApp(
      firebaseConfigured ? config.firebase : localPlaceholderConfig,
    );
export const auth = getAuth(app);

if (firebaseConfigured) void setPersistence(auth, browserLocalPersistence);
if (config.appCheckSiteKey && typeof window !== "undefined") {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(config.appCheckSiteKey),
    isTokenAutoRefreshEnabled: true,
  });
}
