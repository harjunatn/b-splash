// Sisi terpanjang gambar setelah diperkecil. Foto dari HP bisa beberapa MB,
// sedangkan di aplikasi gambar paling lebar tampil sekitar 750 piksel.
const MAX_SIDE = 1600;

export type ResizedImage = { blob: Blob; width: number; height: number };

/**
 * Memperkecil gambar dan mengubahnya menjadi JPEG di browser, sebelum
 * diunggah. Mengembalikan null kalau berkasnya tidak bisa dibaca sebagai
 * gambar.
 */
export async function toJpeg(file: File): Promise<ResizedImage | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return null;
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    return null;
  }

  // JPEG tidak punya transparansi, jadi bagian tembus pandang dibuat putih.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  return blob ? { blob, width, height } : null;
}
