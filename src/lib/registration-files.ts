import { toJpeg } from "@/lib/image-resize";
import { REGISTRATION_FILES_BUCKET } from "@/lib/registrations";
import { createClient } from "@/lib/supabase/client";

const MAX_IMAGE_SOURCE_BYTES = 15 * 1024 * 1024;
// Sama dengan batas bucket. Gambar diperkecil dulu, PDF dikirim apa adanya.
const MAX_PDF_BYTES = 5 * 1024 * 1024;

/**
 * Mengunggah satu berkas pendaftaran (foto peserta atau bukti transfer) ke
 * folder milik akun yang sedang login. Bucket-nya privat: berkas hanya bisa
 * dibuka pengunggahnya dan admin.
 */
export async function uploadRegistrationFile(
  file: File,
  userId: string,
  options: { label: string; allowPdf: boolean },
): Promise<{ path: string } | { error: string }> {
  const { label, allowPdf } = options;
  let body: Blob;
  let extension: "jpg" | "pdf";

  if (allowPdf && file.type === "application/pdf") {
    if (file.size > MAX_PDF_BYTES) {
      return { error: `${label} terlalu besar. PDF maksimal 5 MB.` };
    }
    body = file;
    extension = "pdf";
  } else {
    if (!file.type.startsWith("image/")) {
      return {
        error: allowPdf
          ? `${label} harus berupa gambar atau PDF.`
          : `${label} harus berupa gambar.`,
      };
    }
    if (file.size > MAX_IMAGE_SOURCE_BYTES) {
      return { error: `${label} terlalu besar. Maksimal 15 MB.` };
    }
    const prepared = await toJpeg(file);
    if (!prepared) {
      return { error: `${label} tidak bisa dibaca. Pakai file JPG atau PNG.` };
    }
    body = prepared.blob;
    extension = "jpg";
  }

  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await createClient()
    .storage.from(REGISTRATION_FILES_BUCKET)
    .upload(path, body, {
      contentType: extension === "pdf" ? "application/pdf" : "image/jpeg",
    });
  if (error) {
    console.error("Unggah berkas pendaftaran gagal:", error.message);
    return { error: `${label} gagal diunggah. Coba lagi.` };
  }
  return { path };
}

/** Menghapus berkas yang sudah terunggah tetapi pendaftarannya batal dikirim. */
export async function removeRegistrationFiles(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  await createClient().storage.from(REGISTRATION_FILES_BUCKET).remove(paths);
}
