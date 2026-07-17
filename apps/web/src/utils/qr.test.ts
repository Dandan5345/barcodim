import { describe, expect, it } from "vitest";
import { qrDataUrl } from "./qr";

describe("QR generation", () => {
  it("creates a PNG data URL", async () =>
    expect(await qrDataUrl("https://example.com/#/e/test?t=token")).toMatch(
      /^data:image\/png;base64,/,
    ));
});
