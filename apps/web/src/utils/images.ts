export async function createThumbnail(file: File): Promise<File | null> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    return null;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return null;
  }
  const maxDimension = 1_000;
  const ratio = Math.min(
    1,
    maxDimension / Math.max(bitmap.width, bitmap.height),
  );
  const width = Math.max(1, Math.round(bitmap.width * ratio));
  const height = Math.max(1, Math.round(bitmap.height * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.8),
  );
  return blob
    ? new File([blob], "thumbnail.webp", { type: "image/webp" })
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
