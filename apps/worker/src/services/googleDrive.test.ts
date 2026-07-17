import { afterEach, describe, expect, it, vi } from "vitest";
import { uploadDriveFile } from "./googleDrive";

afterEach(() => vi.unstubAllGlobals());

describe("Google Drive uploads", () => {
  it("uses multipart for a small image", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ id: "small-file-id" }, { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const file = new File([new Uint8Array([1, 2, 3])], "photo.jpg", {
      type: "image/jpeg",
    });
    await expect(
      uploadDriveFile("token", file, "photo.jpg", "folder-id"),
    ).resolves.toBe("small-file-id");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "uploadType=multipart",
    );
  });

  it("uses a resumable session and sends large originals unchanged", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 200,
          headers: { Location: "https://upload.example/session" },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({ id: "large-file-id" }, { status: 201 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "4k.jpg", {
      type: "image/jpeg",
    });
    await expect(
      uploadDriveFile("token", file, "4k.jpg", "folder-id"),
    ).resolves.toBe("large-file-id");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "uploadType=resumable",
    );
    const uploadInit = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect((uploadInit.body as Blob).size).toBe(file.size);
    expect(new Headers(uploadInit.headers).get("Content-Range")).toBe(
      `bytes 0-${file.size - 1}/${file.size}`,
    );
  });
});
