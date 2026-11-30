import { EVENT_IMAGE_BUCKET } from "@/lib/events";
import { toJpeg } from "@/lib/image-resize";
import { createClient } from "@/lib/supabase/client";

const MAX_SOURCE_BYTES = 15 * 1024 * 1024;

export type UploadedEventImage = { path: string; width: number; height: number };

/**
 * Mengunggah gambar event langsung dari browser admin ke Supabase Storage.
 * Hak unggah dijaga policy storage: hanya admin yang lolos.
 */
export async function uploadEventImage(
  file: File,
): Promise<UploadedEventImage | { error: string }> {
  if (!file.type.startsWith("image/")) {
    return { error: "File itu bukan gambar." };
  }
  if (file.size > MAX_SOURCE_BYTES) {
    return { error: "Gambar terlalu besar. Maksimal 15 MB." };
  }

  const prepared = await toJpeg(file);
  if (!prepared) {
    return { error: "Gambar tidak bisa dibaca. Pakai file JPG atau PNG." };
  }

  const path = `${crypto.randomUUID()}.jpg`;
  const { error } = await createClient()
    .storage.from(EVENT_IMAGE_BUCKET)
    .upload(path, prepared.blob, {
      contentType: "image/jpeg",
      cacheControl: "31536000",
    });
  if (error) {
    console.error("Unggah gambar event gagal:", error.message);
    return { error: "Gambar gagal diunggah. Coba lagi." };
  }

  return { path, width: prepared.width, height: prepared.height };
}

/** Menghapus gambar yang sudah terunggah tetapi event-nya batal disimpan. */
export async function removeEventImage(path: string): Promise<void> {
  await createClient().storage.from(EVENT_IMAGE_BUCKET).remove([path]);
}
