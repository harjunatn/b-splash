"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { requireRole, requireUser } from "@/lib/auth";
import { isGuid } from "@/lib/qr";
import { createClient } from "@/lib/supabase/server";

const DECIDED = "Pengajuan ini sudah diputuskan atau dibatalkan.";

const RESCHEDULE_ERRORS: Record<string, string> = {
  not_allowed: "Kamu tidak punya akses untuk ini.",
  booking_not_found: "Pertemuan tidak ditemukan.",
  too_late: "Pindah jadwal paling lambat sehari sebelum sesi.",
  not_reschedulable: "Pertemuan ini tidak bisa dipindah.",
  already_rescheduled: "Pengganti untuk sesi yang dibatalkan ini sudah dipakai.",
  request_exists: "Masih ada pengajuan yang menunggu untuk pertemuan ini.",
  target_not_found: "Sesi tujuan tidak ditemukan.",
  target_not_available: "Sesi itu sudah tidak bisa dipilih. Pilih sesi lain.",
  gender_mismatch: "Coach di sesi itu tidak sesuai untuk anak ini.",
  already_in_session: "Anak ini sudah pernah terdaftar di sesi itu.",
  session_full: "Kursi di sesi itu baru saja terisi. Pilih sesi lain.",
  request_not_found: DECIDED,
  request_not_pending: DECIDED,
  from_booking_changed:
    "Pertemuan asalnya sudah berubah, misalnya anaknya sudah diabsen. Tolak pengajuan ini.",
  target_passed: "Sesi tujuan sudah lewat atau dibatalkan. Tolak pengajuan ini.",
  hold_missing: "Kursi yang ditahan sudah tidak ada. Tolak pengajuan ini.",
  session_not_found: "Sesi tidak ditemukan.",
  session_already_cancelled: "Sesi ini sudah dibatalkan.",
  session_passed: "Sesi yang sudah lewat tidak bisa dibatalkan.",
  reason_required: "Isi alasan pembatalan.",
};

function failure(error: { message: string }): ActionResult {
  return {
    ok: false,
    message:
      RESCHEDULE_ERRORS[error.message.trim()] ?? "Tidak bisa menyimpan. Coba lagi.",
  };
}

const INVALID: ActionResult = { ok: false, message: "Isian tidak valid." };

/** Orang tua mengajukan pindah ke sesi lain. Kursi tujuan langsung ditahan. */
export async function requestReschedule(
  formData: FormData,
): Promise<ActionResult> {
  await requireUser();
  const bookingId = formData.get("bookingId");
  const targetSessionId = formData.get("targetSessionId");
  if (!isGuid(bookingId) || !isGuid(targetSessionId)) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("request_reschedule", {
    p_booking_id: bookingId,
    p_target_session_id: targetSessionId,
  });
  if (error) return failure(error);

  refresh();
  return { ok: true };
}

/** Membatalkan pengajuan yang masih menunggu. */
export async function withdrawReschedule(
  formData: FormData,
): Promise<ActionResult> {
  await requireUser();
  const requestId = formData.get("requestId");
  if (!isGuid(requestId)) return INVALID;

  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_reschedule", {
    p_request_id: requestId,
  });
  if (error) return failure(error);

  refresh();
  return { ok: true };
}

/** Admin menyetujui atau menolak pengajuan. */
export async function decideReschedule(
  formData: FormData,
): Promise<ActionResult> {
  await requireRole("admin");
  const requestId = formData.get("requestId");
  const decision = formData.get("decision");
  const note = formData.get("note");
  if (!isGuid(requestId) || (decision !== "approve" && decision !== "reject")) {
    return INVALID;
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_reschedule", {
    p_request_id: requestId,
    p_approve: decision === "approve",
    p_note: typeof note === "string" ? note.slice(0, 200) : undefined,
  });
  if (error) return failure(error);

  refresh();
  return { ok: true };
}

/** Admin membatalkan satu sesi. Anak yang terjadwal mendapat hak ganti jadwal. */
export async function cancelSession(formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const sessionId = formData.get("sessionId");
  const reason = formData.get("reason");
  if (!isGuid(sessionId) || typeof reason !== "string") return INVALID;

  const supabase = await createClient();
  const { data: affected, error } = await supabase.rpc("cancel_session", {
    p_session_id: sessionId,
    p_reason: reason.slice(0, 200),
  });
  if (error) return failure(error);

  refresh();
  return {
    ok: true,
    message: `Sesi dibatalkan. ${affected} anak mendapat hak ganti jadwal.`,
  };
}
