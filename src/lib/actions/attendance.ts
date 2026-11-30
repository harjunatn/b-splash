"use server";

import { refresh } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { requireStaff } from "@/lib/auth";
import { formatSessionTime } from "@/lib/format";
import { isGuid, parseQrValue, type ScanOutcome } from "@/lib/qr";
import { createClient } from "@/lib/supabase/server";

const ATTENDANCE_ERRORS: Record<string, string> = {
  not_allowed: "Hanya coach dan admin yang boleh mengabsen.",
  booking_not_found: "Data anak di sesi ini tidak ditemukan.",
  session_not_found: "Sesi tidak ditemukan.",
  session_cancelled: "Sesi ini dibatalkan.",
  session_not_today: "Absensi hanya dibuka pada hari sesi.",
  invalid_status: "Status anak ini tidak bisa diubah dari sini.",
};

function failure(error: { message: string }): ActionResult {
  return {
    ok: false,
    message:
      ATTENDANCE_ERRORS[error.message.trim()] ?? "Tidak bisa menyimpan. Coba lagi.",
  };
}

/** Mencatat kehadiran dari hasil scan QR di sebuah sesi. */
export async function checkInByQr(
  sessionId: string,
  rawCode: string,
): Promise<ScanOutcome> {
  await requireStaff();

  const token = typeof rawCode === "string" ? parseQrValue(rawCode.slice(0, 200)) : null;
  if (!isGuid(sessionId)) {
    return { tone: "error", title: "Sesi tidak ditemukan" };
  }
  if (!token) {
    return {
      tone: "error",
      title: "Bukan QR B-Splash",
      detail: "Arahkan kamera ke kartu QR anak.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_in", {
    p_qr_token: token,
    p_session_id: sessionId,
  });
  const row = data?.[0];
  if (error || !row) {
    return {
      tone: "error",
      title: "Tidak bisa mencatat",
      detail: error ? ATTENDANCE_ERRORS[error.message.trim()] : undefined,
    };
  }

  switch (row.result) {
    case "checked_in":
      refresh();
      return { tone: "success", title: `${row.student_name} hadir` };
    case "already_checked_in":
      return {
        tone: "warning",
        title: `${row.student_name} sudah tercatat hadir`,
      };
    case "not_in_session":
      return {
        tone: "error",
        title: `${row.student_name} tidak terdaftar di sesi ini`,
        detail:
          row.other_start_time && row.other_coach_name
            ? `Jadwalnya hari ini pukul ${formatSessionTime(row.other_start_time)} dengan ${row.other_coach_name}.`
            : "Anak ini tidak punya jadwal di tanggal ini.",
      };
    case "pending_approval":
      return {
        tone: "warning",
        title: `${row.student_name} belum disetujui pindah ke sesi ini`,
        detail: "Minta admin menyetujui pengajuannya dulu, lalu scan lagi.",
      };
    case "unknown_qr":
      return {
        tone: "error",
        title: "QR tidak dikenal",
        detail: "Mungkin kartu lama. Minta orang tua membuka QR terbaru di aplikasi.",
      };
    case "session_not_today":
      return { tone: "error", title: "Absensi hanya dibuka pada hari sesi" };
    case "session_cancelled":
      return { tone: "error", title: "Sesi ini dibatalkan" };
    default:
      return { tone: "error", title: "Tidak bisa mencatat" };
  }
}

/** Absen manual: coach mengetuk nama anak yang QR-nya tertinggal. */
export async function checkInManual(formData: FormData): Promise<ActionResult> {
  await requireStaff();
  const bookingId = formData.get("bookingId");
  if (!isGuid(bookingId)) return { ok: false, message: "Isian tidak valid." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("check_in_manual", {
    p_booking_id: bookingId,
  });
  if (error) return failure(error);

  refresh();
  return { ok: true };
}

/** Membatalkan absen yang salah. */
export async function undoCheckIn(formData: FormData): Promise<ActionResult> {
  await requireStaff();
  const bookingId = formData.get("bookingId");
  if (!isGuid(bookingId)) return { ok: false, message: "Isian tidak valid." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("undo_check_in", {
    p_booking_id: bookingId,
  });
  if (error) return failure(error);

  refresh();
  return { ok: true };
}
