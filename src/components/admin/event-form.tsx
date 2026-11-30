"use client";

import type { ReactNode } from "react";
import { ActionForm } from "@/components/action-form";
import type { ActionResult } from "@/lib/action-result";
import { saveEvent } from "@/lib/actions/events";
import { removeEventImage, uploadEventImage } from "@/lib/event-image";

/**
 * Form tambah atau ubah event. Gambarnya diperkecil dan diunggah langsung dari
 * browser ke Supabase Storage, lalu Server Action hanya menerima nama filenya.
 * Dengan begitu foto besar dari HP tidak lewat server aplikasi.
 */
export function EventForm({
  children,
  className,
  resetOnSuccess,
}: {
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  async function submit(formData: FormData): Promise<ActionResult> {
    const file = formData.get("image");
    formData.delete("image");

    let uploadedPath: string | null = null;
    if (file instanceof File && file.size > 0) {
      const uploaded = await uploadEventImage(file);
      if ("error" in uploaded) return { ok: false, message: uploaded.error };

      uploadedPath = uploaded.path;
      formData.set("imagePath", uploaded.path);
      formData.set("imageWidth", String(uploaded.width));
      formData.set("imageHeight", String(uploaded.height));
    }

    try {
      const result = await saveEvent(formData);
      // Event batal disimpan, jadi gambar yang baru diunggah ikut dibuang.
      if (!result.ok && uploadedPath) await removeEventImage(uploadedPath);
      return result;
    } catch (error) {
      if (uploadedPath) await removeEventImage(uploadedPath);
      throw error;
    }
  }

  return (
    <ActionForm
      action={submit}
      className={className}
      resetOnSuccess={resetOnSuccess}
    >
      {children}
    </ActionForm>
  );
}
