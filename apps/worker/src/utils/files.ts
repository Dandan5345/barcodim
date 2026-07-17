import { AppError, cleanText } from "./http";

const signatures: { mime: string; matches: (bytes: Uint8Array) => boolean }[] =
  [
    {
      mime: "image/jpeg",
      matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
    },
    {
      mime: "image/png",
      matches: (b) =>
        b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
    },
    {
      mime: "image/webp",
      matches: (b) =>
        String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...b.slice(8, 12)) === "WEBP",
    },
    {
      mime: "image/heic",
      matches: (b) =>
        String.fromCharCode(...b.slice(4, 12)).startsWith("ftyp") &&
        ["heic", "heix", "hevc", "mif1"].includes(
          String.fromCharCode(...b.slice(8, 12)),
        ),
    },
  ];

export async function validateImage(
  file: File,
  maxBytes: number,
): Promise<string> {
  if (file.size <= 0 || file.size > maxBytes)
    throw new AppError(413, "FILE_TOO_LARGE", "התמונה גדולה מהמותר באירוע");
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const detected = signatures.find((signature) => signature.matches(bytes));
  if (!detected)
    throw new AppError(
      422,
      "UNSUPPORTED_IMAGE",
      "הקובץ אינו תמונה בפורמט נתמך",
    );
  if (
    file.type &&
    ![
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
      "image/heif",
    ].includes(file.type)
  ) {
    throw new AppError(422, "MIME_MISMATCH", "סוג הקובץ אינו תואם לתמונה");
  }
  return detected.mime === "image/heic" && file.type === "image/heif"
    ? "image/heif"
    : detected.mime;
}

export function safeOriginalName(name: string): string {
  return cleanText(name.replace(/[\\/]/g, "_"), 160) || "image";
}

export function driveStoredName(
  uploadId: string,
  originalName: string,
  mime: string,
): string {
  const safe = safeOriginalName(originalName);
  const base = cleanText(safe.replace(/\.[^.]+$/, ""), 100) || "image";
  return `${base}-${uploadId.slice(0, 8)}.${extensionForMime(mime)}`;
}

export function extensionForMime(mime: string): string {
  return (
    {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/heic": "heic",
      "image/heif": "heif",
    }[mime] ?? "img"
  );
}
