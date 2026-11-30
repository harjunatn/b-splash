"use client";

import type { ReactNode } from "react";
import { ActionForm } from "@/components/action-form";
import type { ActionResult } from "@/lib/action-result";
import { submitRegistration } from "@/lib/actions/registration";
import {
  removeRegistrationFiles,
  uploadRegistrationFile,
} from "@/lib/registration-files";

/**
 * Form pendaftaran murid baru. Foto peserta dan bukti transfer diunggah dari
 * browser ke folder privat milik akun ini, lalu Server Action hanya menerima
 * nama berkasnya. Kalau pendaftaran gagal dikirim, berkasnya dihapus lagi.
 */
export function RegistrationForm({
  userId,
  children,
  className,
}: {
  userId: string;
  children: ReactNode;
  className?: string;
}) {
  async function submit(formData: FormData): Promise<ActionResult> {
    const photo = formData.get("photo");
    const proof = formData.get("paymentProof");
    formData.delete("photo");
    formData.delete("paymentProof");

    if (!(photo instanceof File) || photo.size === 0) {
      return { ok: false, message: "Unggah foto diri peserta dulu." };
    }
    if (!(proof instanceof File) || proof.size === 0) {
      return { ok: false, message: "Unggah bukti transfer dulu." };
    }

    const uploaded: string[] = [];
    try {
      const photoResult = await uploadRegistrationFile(photo, userId, {
        label: "Foto peserta",
        allowPdf: false,
      });
      if ("error" in photoResult) {
        return { ok: false, message: photoResult.error };
      }
      uploaded.push(photoResult.path);

      const proofResult = await uploadRegistrationFile(proof, userId, {
        label: "Bukti transfer",
        allowPdf: true,
      });
      if ("error" in proofResult) {
        await removeRegistrationFiles(uploaded);
        return { ok: false, message: proofResult.error };
      }
      uploaded.push(proofResult.path);

      formData.set("photoPath", photoResult.path);
      formData.set("paymentProofPath", proofResult.path);

      const result = await submitRegistration(formData);
      if (!result.ok) await removeRegistrationFiles(uploaded);
      return result;
    } catch (error) {
      await removeRegistrationFiles(uploaded);
      throw error;
    }
  }

  return (
    <ActionForm action={submit} className={className}>
      {children}
    </ActionForm>
  );
}
