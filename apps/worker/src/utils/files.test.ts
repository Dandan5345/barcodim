import { describe, expect, it } from "vitest";
import { driveStoredName, safeOriginalName, validateImage } from "./files";

describe("file validation", () => {
  it("recognizes JPEG magic bytes", async () => {
    const file = new File(
      [new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])],
      "photo.jpg",
      { type: "image/jpeg" },
    );
    await expect(validateImage(file, 100)).resolves.toBe("image/jpeg");
  });

  it("rejects executable content with an image extension", async () => {
    const file = new File(["MZ executable"], "photo.jpg", {
      type: "image/jpeg",
    });
    await expect(validateImage(file, 100)).rejects.toMatchObject({
      code: "UNSUPPORTED_IMAGE",
    });
  });

  it("sanitizes path-like names", () =>
    expect(safeOriginalName("../../secret.jpg")).not.toContain("/"));

  it("creates a readable unique Drive name with the validated extension", () =>
    expect(
      driveStoredName(
        "12345678-1234-4234-9234-123456789abc",
        "חתונה.PNG",
        "image/png",
      ),
    ).toBe("חתונה-12345678.png"));
});
