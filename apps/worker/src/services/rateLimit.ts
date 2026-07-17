import type { Bindings } from "../types/env";
import { sha256 } from "../utils/crypto";
import { AppError } from "../utils/http";

export async function enforceRateLimit(
  env: Bindings,
  request: Request,
  scope: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  if (!env.RATE_LIMITS) return;
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const ipHash = (
    await sha256(`${scope}:${ip}:${env.TOKEN_ENCRYPTION_KEY.slice(0, 12)}`)
  ).slice(0, 24);
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = `rate:${scope}:${ipHash}:${bucket}`;
  const current = Number((await env.RATE_LIMITS.get(key)) ?? "0");
  if (current >= limit)
    throw new AppError(
      429,
      "RATE_LIMITED",
      "בוצעו יותר מדי בקשות; נסו שוב בעוד רגע",
    );
  await env.RATE_LIMITS.put(key, String(current + 1), {
    expirationTtl: Math.max(60, windowSeconds * 2),
  });
}
