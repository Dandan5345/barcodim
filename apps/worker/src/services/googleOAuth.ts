import type { Bindings } from "../types/env";
import { AppError } from "../utils/http";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
}

async function tokenRequest(body: URLSearchParams): Promise<TokenResponse> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const result = (await response.json()) as TokenResponse;
  if (!response.ok || !result.access_token) {
    throw new AppError(
      502,
      "GOOGLE_TOKEN_EXCHANGE_FAILED",
      "החיבור ל-Google Drive נכשל",
    );
  }
  return result;
}

export function googleAuthorizationUrl(
  env: Bindings,
  state: string,
  codeChallenge: string,
): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: env.GOOGLE_OAUTH_REDIRECT_URI,
    response_type: "code",
    scope: DRIVE_SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "false",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

export function exchangeAuthorizationCode(
  env: Bindings,
  code: string,
  codeVerifier: string,
): Promise<TokenResponse> {
  return tokenRequest(
    new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: env.GOOGLE_OAUTH_REDIRECT_URI,
      grant_type: "authorization_code",
      code,
      code_verifier: codeVerifier,
    }),
  );
}

export async function refreshAccessToken(
  env: Bindings,
  refreshToken: string,
): Promise<string> {
  const result = await tokenRequest(
    new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  );
  if (!result.access_token)
    throw new AppError(
      401,
      "DRIVE_RECONNECT_REQUIRED",
      "יש לחבר מחדש את Google Drive",
    );
  return result.access_token;
}

export async function revokeGoogleToken(token: string): Promise<void> {
  await fetch(
    `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    },
  );
}

export async function googleAccountEmail(
  accessToken: string,
): Promise<string | undefined> {
  const response = await fetch(
    "https://www.googleapis.com/oauth2/v3/userinfo",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!response.ok) return undefined;
  return ((await response.json()) as { email?: string }).email;
}
