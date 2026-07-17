import {
  base64UrlToBytes,
  bytesToBase64Url,
  randomToken,
  toArrayBuffer,
  utf8,
} from "./encoding";

export { randomToken };

export async function sha256(value: string): Promise<string> {
  return bytesToBase64Url(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", toArrayBuffer(utf8(value))),
    ),
  );
}

async function encryptionKey(secret: string): Promise<CryptoKey> {
  const raw = base64UrlToBytes(secret);
  if (raw.byteLength !== 32)
    throw new Error(
      "TOKEN_ENCRYPTION_KEY must be 32 bytes encoded as base64url",
    );
  return crypto.subtle.importKey("raw", toArrayBuffer(raw), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

export async function encryptSecret(
  value: string,
  secret: string,
): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    await encryptionKey(secret),
    toArrayBuffer(utf8(value)),
  );
  return {
    ciphertext: bytesToBase64Url(new Uint8Array(encrypted)),
    iv: bytesToBase64Url(iv),
  };
}

export async function decryptSecret(
  ciphertext: string,
  iv: string,
  secret: string,
): Promise<string> {
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(base64UrlToBytes(iv)) },
    await encryptionKey(secret),
    toArrayBuffer(base64UrlToBytes(ciphertext)),
  );
  return new TextDecoder().decode(decrypted);
}

export function constantTimeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  let difference = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1)
    difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
  return difference === 0;
}
