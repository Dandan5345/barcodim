export async function createThumbnail(file: File): Promise<File | null> {
  if (
    ![
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
      "image/heif",
    ].includes(file.type)
  )
    return null;

  let source: CanvasImageSource;
  let width: number;
  let height: number;
  let cleanup: () => void;

  // Camera JPEGs often store the phone's orientation in EXIF instead of
  // rotating the pixels. An HTMLImageElement uses the exact same decoding
  // path as the gallery's <img>, which avoids Safari/WebKit applying that
  // orientation differently when the thumbnail is drawn through ImageBitmap.
  const objectUrl = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = "async";
  image.src = objectUrl;
  try {
    await image.decode();
    source = image;
    width = image.naturalWidth;
    height = image.naturalHeight;
    cleanup = () => URL.revokeObjectURL(objectUrl);
  } catch {
    URL.revokeObjectURL(objectUrl);
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      source = bitmap;
      width = bitmap.width;
      height = bitmap.height;
      cleanup = () => bitmap.close();
    } catch {
      return null;
    }
  }

  const maxDimension = 2_048;
  const ratio = Math.min(1, maxDimension / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * ratio));
  const targetHeight = Math.max(1, Math.round(height * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext("2d");
  if (!context) {
    cleanup();
    return null;
  }
  context.drawImage(source, 0, 0, targetWidth, targetHeight);
  cleanup();

  const encode = (type: "image/webp" | "image/jpeg", quality: number) =>
    new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, type, quality),
    );
  const webp = await encode("image/webp", 0.88);
  if (webp?.type === "image/webp")
    return new File([webp], "thumbnail.webp", { type: "image/webp" });

  const jpeg = await encode("image/jpeg", 0.9);
  return jpeg
    ? new File([jpeg], "thumbnail.jpg", { type: "image/jpeg" })
    : null;
}

export function uploadPublicPhoto(
  workerUrl: string,
  slug: string,
  token: string,
  form: FormData,
  onProgress: (percent: number) => void,
): Promise<{ id: string; status: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `${workerUrl}/api/public/events/${encodeURIComponent(slug)}/uploads?token=${encodeURIComponent(token)}`,
    );
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable)
        onProgress(Math.round((event.loaded / event.total) * 100));
    });
    xhr.addEventListener("load", () => {
      const parsed = JSON.parse(xhr.responseText || "{}") as {
        photo?: { id: string; status: string };
        error?: { message: string };
      };
      if (xhr.status >= 200 && xhr.status < 300 && parsed.photo)
        resolve(parsed.photo);
      else reject(new Error(parsed.error?.message ?? "ההעלאה נכשלה"));
    });
    xhr.addEventListener("error", () => reject(new Error("אין חיבור לרשת")));
    xhr.addEventListener("abort", () => reject(new Error("ההעלאה בוטלה")));
    xhr.send(form);
  });
}
