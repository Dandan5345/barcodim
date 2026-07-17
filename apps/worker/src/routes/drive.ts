import { Hono } from "hono";
import type { AppEnvironment } from "../types/env";
import type { GoogleConnection } from "../types/models";
import {
  randomToken,
  sha256,
  encryptSecret,
  decryptSecret,
} from "../utils/crypto";
import { AppError } from "../utils/http";
import {
  exchangeAuthorizationCode,
  googleAccountEmail,
  googleAuthorizationUrl,
  refreshAccessToken,
  revokeGoogleToken,
} from "../services/googleOAuth";

export const driveRoutes = new Hono<AppEnvironment>();

driveRoutes.post("/connect/start", async (c) => {
  if (!c.env.RATE_LIMITS)
    throw new AppError(
      503,
      "OAUTH_STATE_STORE_UNAVAILABLE",
      "חיבור Drive אינו מוגדר בסביבה זו",
    );
  const state = randomToken(32);
  const verifier = randomToken(48);
  const challenge = await sha256(verifier);
  const requested = await c.req
    .json<{ returnPath?: string }>()
    .catch(() => ({ returnPath: undefined }));
  const returnPath = ["/dashboard", "/dashboard/events/new"].includes(
    requested.returnPath ?? "",
  )
    ? requested.returnPath
    : "/dashboard";
  await c.env.RATE_LIMITS.put(
    `oauth:${state}`,
    JSON.stringify({
      uid: c.get("authUser").uid,
      verifier,
      createdAt: Date.now(),
      returnPath,
    }),
    { expirationTtl: 600 },
  );
  return c.json({
    authorizationUrl: googleAuthorizationUrl(c.env, state, challenge),
  });
});

driveRoutes.get("/connect/callback", async (c) => {
  const state = c.req.query("state");
  const code = c.req.query("code");
  const oauthError = c.req.query("error");
  const destination = c.env.APP_PUBLIC_URL.replace(/\/$/, "");
  if (oauthError)
    return c.redirect(`${destination}/#/dashboard?drive=cancelled`);
  if (!state || !code || !c.env.RATE_LIMITS)
    throw new AppError(401, "INVALID_OAUTH_STATE", "בקשת החיבור אינה תקינה");
  const stored = await c.env.RATE_LIMITS.get(`oauth:${state}`);
  await c.env.RATE_LIMITS.delete(`oauth:${state}`);
  if (!stored)
    throw new AppError(401, "OAUTH_STATE_EXPIRED", "בקשת החיבור פגה; נסו שוב");
  const parsed = JSON.parse(stored) as {
    uid: string;
    verifier: string;
    createdAt: number;
    returnPath?: string;
  };
  if (Date.now() - parsed.createdAt > 600_000)
    throw new AppError(401, "OAUTH_STATE_EXPIRED", "בקשת החיבור פגה; נסו שוב");
  const result = await exchangeAuthorizationCode(c.env, code, parsed.verifier);
  if (!result.refresh_token)
    throw new AppError(
      409,
      "GOOGLE_REFRESH_TOKEN_MISSING",
      "Google לא החזיר הרשאה קבועה; נסו לחבר מחדש",
    );
  const encrypted = await encryptSecret(
    result.refresh_token,
    c.env.TOKEN_ENCRYPTION_KEY,
  );
  const now = new Date().toISOString();
  const email = result.access_token
    ? await googleAccountEmail(result.access_token)
    : undefined;
  const connection: GoogleConnection = {
    encryptedRefreshToken: encrypted.ciphertext,
    encryptionIv: encrypted.iv,
    scopes: (
      result.scope ?? "https://www.googleapis.com/auth/drive.file"
    ).split(" "),
    ...(email ? { googleAccountEmail: email } : {}),
    connectedAt: now,
    updatedAt: now,
  };
  await c
    .get("firestore")
    .upsert(`privateGoogleConnections/${parsed.uid}`, { ...connection });
  await c
    .get("firestore")
    .upsert(`users/${parsed.uid}`, { driveConnected: true, updatedAt: now }, [
      "driveConnected",
      "updatedAt",
    ]);
  const returnPath = ["/dashboard", "/dashboard/events/new"].includes(
    parsed.returnPath ?? "",
  )
    ? parsed.returnPath
    : "/dashboard";
  return c.redirect(`${destination}/#${returnPath}?drive=connected`);
});

driveRoutes.get("/status", async (c) => {
  const connection = await c
    .get("firestore")
    .get<GoogleConnection>(`privateGoogleConnections/${c.get("authUser").uid}`);
  return c.json({
    connected: Boolean(connection),
    googleAccountEmail: connection?.googleAccountEmail ?? null,
  });
});

driveRoutes.post("/disconnect", async (c) => {
  const uid = c.get("authUser").uid;
  const connection = await c
    .get("firestore")
    .get<GoogleConnection>(`privateGoogleConnections/${uid}`);
  if (connection) {
    const refreshToken = await decryptSecret(
      connection.encryptedRefreshToken,
      connection.encryptionIv,
      c.env.TOKEN_ENCRYPTION_KEY,
    );
    try {
      const accessToken = await refreshAccessToken(c.env, refreshToken);
      await revokeGoogleToken(accessToken);
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
    }
    await c.get("firestore").delete(`privateGoogleConnections/${uid}`);
  }
  await c
    .get("firestore")
    .upsert(
      `users/${uid}`,
      { driveConnected: false, updatedAt: new Date().toISOString() },
      ["driveConnected", "updatedAt"],
    );
  return c.json({ connected: false });
});
