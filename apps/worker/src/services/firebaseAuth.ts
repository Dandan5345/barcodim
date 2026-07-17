import type { AuthUser } from "../types/models";
import { base64UrlToBytes, decodeUtf8, toArrayBuffer } from "../utils/encoding";
import { AppError } from "../utils/http";

interface JwtHeader {
  alg?: string;
  kid?: string;
}
interface JwtPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  email?: string;
  name?: string;
  picture?: string;
}

interface JwkSet {
  keys: (JsonWebKey & { kid?: string })[];
}

export async function verifyFirebaseIdToken(
  token: string,
  projectId: string,
): Promise<AuthUser> {
  const parts = token.split(".");
  if (parts.length !== 3)
    throw new AppError(401, "INVALID_AUTH_TOKEN", "נדרש להתחבר מחדש");
  const [headerPart, payloadPart, signaturePart] = parts as [
    string,
    string,
    string,
  ];
  let header: JwtHeader;
  let payload: JwtPayload;
  try {
    header = JSON.parse(
      decodeUtf8(toArrayBuffer(base64UrlToBytes(headerPart))),
    ) as JwtHeader;
    payload = JSON.parse(
      decodeUtf8(toArrayBuffer(base64UrlToBytes(payloadPart))),
    ) as JwtPayload;
  } catch {
    throw new AppError(401, "INVALID_AUTH_TOKEN", "אסימון ההתחברות אינו תקין");
  }
  const now = Math.floor(Date.now() / 1000);
  if (
    header.alg !== "RS256" ||
    !header.kid ||
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    !payload.sub ||
    payload.sub.length > 128 ||
    !payload.exp ||
    payload.exp <= now ||
    !payload.iat ||
    payload.iat > now + 60
  ) {
    throw new AppError(401, "INVALID_AUTH_TOKEN", "אסימון ההתחברות אינו תקף");
  }
  const response = await fetch(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  );
  if (!response.ok)
    throw new AppError(
      503,
      "AUTH_KEYS_UNAVAILABLE",
      "שירות האימות אינו זמין כרגע",
    );
  const set = (await response.json()) as JwkSet;
  const jwk = set.keys.find((candidate) => candidate.kid === header.kid);
  if (!jwk)
    throw new AppError(401, "INVALID_AUTH_TOKEN", "מפתח החתימה אינו מוכר");
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    toArrayBuffer(base64UrlToBytes(signaturePart)),
    toArrayBuffer(new TextEncoder().encode(`${headerPart}.${payloadPart}`)),
  );
  if (!valid)
    throw new AppError(401, "INVALID_AUTH_TOKEN", "חתימת ההתחברות אינה תקפה");
  return {
    uid: payload.sub,
    email: payload.email ?? null,
    name: payload.name ?? null,
    picture: payload.picture ?? null,
  };
}
