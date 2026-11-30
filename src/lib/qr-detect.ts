// Pembaca QR dari gambar kamera. Hanya untuk dijalankan di browser.
//
// Memakai BarcodeDetector bawaan browser kalau ada (lebih cepat dan hemat
// baterai). Browser yang belum punya, termasuk Safari di iPhone, memakai jsQR
// yang baru diunduh saat dibutuhkan.

type DetectedBarcode = { rawValue: string };

type BarcodeDetectorLike = {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
};

type BarcodeDetectorConstructor = {
  new (options?: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats(): Promise<string[]>;
};

export type QrDetector = (video: HTMLVideoElement) => Promise<string | null>;

// Gambar diperkecil ke ukuran ini sebelum dibaca jsQR supaya tetap ringan.
const FALLBACK_SIZE = 480;

export async function createQrDetector(): Promise<QrDetector> {
  const Native = (
    window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
  ).BarcodeDetector;

  if (Native) {
    try {
      const formats = await Native.getSupportedFormats();
      if (formats.includes("qr_code")) {
        const detector = new Native({ formats: ["qr_code"] });
        return async (video) => {
          const [first] = await detector.detect(video);
          return first?.rawValue ?? null;
        };
      }
    } catch {
      // Lanjut ke jsQR.
    }
  }

  const { default: jsQR } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });

  return async (video) => {
    const side = Math.min(video.videoWidth, video.videoHeight);
    if (!context || side === 0) return null;

    // Ambil kotak di tengah gambar, sama dengan yang tampil di layar.
    const size = Math.min(side, FALLBACK_SIZE);
    canvas.width = size;
    canvas.height = size;
    context.drawImage(
      video,
      (video.videoWidth - side) / 2,
      (video.videoHeight - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );

    const image = context.getImageData(0, 0, size, size);
    return jsQR(image.data, size, size, { inversionAttempts: "dontInvert" })?.data ?? null;
  };
}

export function cameraErrorMessage(error: unknown): string {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "Kamera hanya bisa dipakai lewat alamat HTTPS. Pakai absen manual di daftar bawah.";
  }

  const name = error instanceof DOMException ? error.name : "";
  switch (name) {
    case "NotAllowedError":
      return "Izin kamera ditolak. Izinkan kamera untuk situs ini di pengaturan browser, lalu coba lagi.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "Kamera tidak ditemukan di perangkat ini. Pakai absen manual di daftar bawah.";
    case "NotReadableError":
      return "Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu, lalu coba lagi.";
    default:
      return "Kamera tidak bisa dinyalakan. Pakai absen manual di daftar bawah.";
  }
}
