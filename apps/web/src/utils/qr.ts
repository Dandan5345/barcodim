import QRCode from "qrcode";

function download(dataUrl: string, filename: string): void {
  const anchor = document.createElement("a");
  anchor.href = dataUrl;
  anchor.download = filename;
  anchor.click();
}

export function qrDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    width: 900,
    margin: 4,
    errorCorrectionLevel: "H",
    color: { dark: "#241f1c", light: "#ffffff" },
  });
}

export async function downloadQrPng(url: string, name: string): Promise<void> {
  download(await qrDataUrl(url), `${name}-qr.png`);
}

export async function downloadQrSvg(url: string, name: string): Promise<void> {
  const svg = await QRCode.toString(url, {
    type: "svg",
    margin: 4,
    errorCorrectionLevel: "H",
  });
  download(
    URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })),
    `${name}-qr.svg`,
  );
}
