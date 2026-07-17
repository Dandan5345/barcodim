import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, sha256 } from "./crypto";
import { bytesToBase64Url } from "./encoding";

describe("crypto helpers", () => {
  it("hashes deterministically without returning plaintext", async () => {
    const first = await sha256("event-token");
    expect(first).toBe(await sha256("event-token"));
    expect(first).not.toContain("event-token");
  });

  it("encrypts and decrypts with AES-GCM", async () => {
    const key = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    const encrypted = await encryptSecret("refresh-token", key);
    expect(encrypted.ciphertext).not.toContain("refresh-token");
    expect(await decryptSecret(encrypted.ciphertext, encrypted.iv, key)).toBe(
      "refresh-token",
    );
  });
});
