"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireRole, requireUser } from "@/lib/auth";
import { isDateString, monthRange, todayInJakarta } from "@/lib/dates";
import { AGE_GROUPS, REGISTRATION_FILES_BUCKET } from "@/lib/registrations";
import { createClient } from "@/lib/supabase/server";

const id = z.guid();
const optionalId = z
  .union([id, z.literal("").transform(() => null)])
  .optional()
  .transform((v) => v ?? null);
const requiredText = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, `${label} minimal ${min} huruf.`)
    .max(max, `${label} maksimal ${max} huruf.`);
const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} huruf.`)
    .optional()
    .transform((v) => v || undefined);
const optionalHttps = (label: string) =>
  z
    .string()
    .trim()
    .max(500, `${label} terlalu panjang.`)
    .refine((v) => v === "" || /^https:\/\/\S+$/.test(v), {
      message: `${label} harus diawali https:// dan tanpa spasi.`,
    })
    .transform((v) => v || null);
const rupiah = (label: string) =>
  z.coerce
    .number(`${label} harus berupa angka.`)
    .int(`${label} harus bilangan bulat.`)
    .min(0, `${label} tidak boleh negatif.`)
    .max(100_000_000, `${label} terlalu besar.`);

const DECIDED = "Pendaftaran ini sudah diputuskan atau dibatalkan.";

const ERRORS: Record<string, string> = {
  not_authenticated: "Kamu perlu masuk dulu.",
  not_allowed: "Hanya admin yang boleh melakukan ini.",
  profile_missing: "Akun pendaftar tidak ditemukan.",
  invalid_input: "Isian belum lengkap atau tidak valid.",
  package_not_available: "Paket itu sudah tidak tersedia. Pilih paket lain.",
  slot_not_available: "Jadwal itu sudah tidak tersedia. Pilih jadwal lain.",
  file_missing:
    "Foto peserta atau bukti transfer tidak ditemukan. Unggah ulang lalu kirim lagi.",
  duplicate_registration:
    "Peserta dengan nama ini sudah didaftarkan dan masih menunggu konfirmasi.",
  too_many_pending:
    "Masih ada 5 pendaftaran yang menunggu. Tunggu konfirmasi admin dulu.",
  registration_not_found: DECIDED,
  registration_not_pending: DECIDED,
  student_not_found: "Murid tidak ditemukan.",
  invalid_start_date: "Tanggal mulai tidak valid.",
  slot_full: "Slot itu sudah penuh. Pilih slot lain, atau setujui tanpa slot.",
  session_full_makeup:
    "Ada sesi mendatang di slot itu yang sudah penuh karena anak pengganti. Pilih slot lain, atau setujui tanpa slot.",
};

function failure(error: { message: string }, roleConflict: string): ActionResult {
  const code = error.message.trim();
  return {
    ok: false,
    message:
      code === "role_conflict"
        ? roleConflict
        : (ERRORS[code] ?? "Tidak bisa menyimpan. Coba lagi."),
  };
}

function invalid(error: z.ZodError): ActionResult {
  return {
    ok: false,
    message: error.issues[0]?.message ?? "Isian tidak valid.",
  };
}

const REGISTRANT_ROLE_CONFLICT =
  "Akun admin atau coach tidak bisa dipakai mendaftarkan peserta. Masuk dengan akun lain.";
const ADMIN_ROLE_CONFLICT =
  "Akun pendaftar sudah terdaftar sebagai admin atau coach, jadi tidak bisa dijadikan orang tua.";

// Nama berkas dibuat form setelah mengunggah: <id akun>/<uuid>.<jpg|pdf>.
const filePath = (extensions: string) =>
  z.string().regex(new RegExp(`^[0-9a-f-]{36}/[0-9a-f-]{36}\\.(${extensions})$`));

const registrationInput = z.object({
  childName: requiredText("Nama peserta", 2, 80),
  gender: z.enum(["male", "female"], "Pilih jenis kelamin peserta."),
  birthDate: z
    .string()
    .refine((v) => v === "" || isDateString(v), "Tanggal lahir tidak valid.")
    .transform((v) => v || undefined),
  ageGroup: z.enum(AGE_GROUPS, "Pilih kelompok umur."),
  occupation: requiredText("Kelas atau pekerjaan", 2, 80),
  jerseySize: optionalText("Ukuran jersey", 40),
  parentName: requiredText("Nama orang tua atau wali", 2, 80),
  parentAddress: requiredText("Alamat", 5, 200),
  parentPhone: z
    .string()
    .transform((v) => v.replace(/[^\d]/g, ""))
    .refine((v) => v.length >= 9 && v.length <= 15, {
      message: "Nomor HP tidak valid.",
    }),
  packageId: z.guid("Pilih paket."),
  // "<hari>-<jam>", misalnya "6-08:00" untuk Sabtu pukul 08.00. Kosong berarti
  // minta dibantu admin.
  preferredSession: z
    .string()
    .regex(/^([0-6]-([01]\d|2[0-3]):00)?$/, "Sesi yang dipilih tidak valid.")
    .optional()
    .transform((value) => {
      if (!value) return null;
      const [day, time] = value.split("-");
      return { day: Number(day), time };
    }),
  scheduleRequest: optionalText("Jadwal yang diinginkan", 200),
  goal: optionalText("Tujuan", 200),
  waterExperience: optionalText("Pengalaman bermain air", 200),
  specialNeeds: optionalText("Kekhususan keadaan", 200),
  note: optionalText("Informasi tambahan", 500),
  photoPath: filePath("jpg"),
  paymentProofPath: filePath("jpg|pdf"),
  consent: z.literal("on", "Centang persetujuan penyimpanan data dulu."),
});

/** Pendaftar mengajukan satu peserta sebagai murid baru. */
export async function submitRegistration(
  formData: FormData,
): Promise<ActionResult> {
  await requireUser();
  const parsed = registrationInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const input = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_registration", {
    p_parent_name: input.parentName,
    p_parent_phone: input.parentPhone,
    p_parent_address: input.parentAddress,
    p_child_name: input.childName,
    p_child_gender: input.gender,
    p_age_group: input.ageGroup,
    p_occupation: input.occupation,
    p_package_id: input.packageId,
    p_payment_proof_path: input.paymentProofPath,
    p_photo_path: input.photoPath,
    p_birth_date: input.birthDate,
    p_jersey_size: input.jerseySize,
    p_preferred_day: input.preferredSession?.day,
    p_preferred_time: input.preferredSession?.time,
    p_schedule_request: input.scheduleRequest,
    p_goal: input.goal,
    p_water_experience: input.waterExperience,
    p_special_needs: input.specialNeeds,
    p_note: input.note,
  });
  if (error) return failure(error, REGISTRANT_ROLE_CONFLICT);

  refresh();
  return {
    ok: true,
    message: `Pendaftaran ${input.childName} terkirim. Admin B-Splash akan mengonfirmasinya.`,
  };
}

/** Pendaftar membatalkan pendaftaran yang masih menunggu. */
export async function withdrawRegistration(
  formData: FormData,
): Promise<ActionResult> {
  await requireUser();
  const parsed = z
    .object({ registrationId: id })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_registration", {
    p_registration_id: parsed.data.registrationId,
  });
  if (error) return failure(error, REGISTRANT_ROLE_CONFLICT);

  // Pendaftarannya batal, jadi foto dan bukti transfernya ikut dihapus.
  const { data: registration } = await supabase
    .from("registrations")
    .select("payment_proof_path, photo_path")
    .eq("id", parsed.data.registrationId)
    .maybeSingle();
  const paths = [
    registration?.payment_proof_path,
    registration?.photo_path,
  ].filter((path) => typeof path === "string");
  if (paths.length > 0) {
    const removed = await supabase.storage
      .from(REGISTRATION_FILES_BUCKET)
      .remove(paths);
    if (removed.error) {
      console.error("Hapus berkas pendaftaran gagal:", removed.error.message);
    }
  }

  refresh();
  return { ok: true };
}

/**
 * Admin menyetujui pendaftaran sebagai murid baru. Les dimulai tiap awal
 * bulan, jadi pilihan bawaannya tanggal 1 bulan depan.
 */
export async function approveRegistration(
  formData: FormData,
): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = z
    .object({
      registrationId: id,
      slotId: optionalId,
      start: z.enum(["next_month", "now"]),
      markPaid: z.literal("on").optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const today = todayInJakarta();
  const startDate =
    parsed.data.start === "now"
      ? today
      : `${monthRange(today.slice(0, 7)).next}-01`;

  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_registration", {
    p_registration_id: parsed.data.registrationId,
    p_slot_id: parsed.data.slotId ?? undefined,
    p_start_date: startDate,
    p_mark_paid: parsed.data.markPaid === "on",
  });
  if (error) return failure(error, ADMIN_ROLE_CONFLICT);

  refresh();
  return { ok: true };
}

/** Admin menghubungkan pendaftar ke murid yang sudah ada. */
export async function linkRegistration(
  formData: FormData,
): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = z
    .object({ registrationId: id, studentId: id })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, message: "Pilih murid yang mau dihubungkan." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("link_registration", {
    p_registration_id: parsed.data.registrationId,
    p_student_id: parsed.data.studentId,
  });
  if (error) return failure(error, ADMIN_ROLE_CONFLICT);

  refresh();
  return { ok: true };
}

export async function rejectRegistration(
  formData: FormData,
): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = z
    .object({ registrationId: id, note: z.string().trim().max(200) })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc("reject_registration", {
    p_registration_id: parsed.data.registrationId,
    p_note: parsed.data.note || undefined,
  });
  if (error) return failure(error, ADMIN_ROLE_CONFLICT);

  refresh();
  return { ok: true };
}

// --- Pengaturan pendaftaran --------------------------------------------------

/** Admin mengubah biaya pendaftaran, rekening, catatan, dan link grup. */
export async function saveRegistrationSettings(
  formData: FormData,
): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = z
    .object({
      registrationFee: rupiah("Biaya pendaftaran"),
      bankAccount: z.string().trim().max(200, "Rekening maksimal 200 huruf."),
      notes: z.string().trim().max(2000, "Catatan maksimal 2000 huruf."),
      whatsappGroupUrl: optionalHttps("Link grup WhatsApp"),
      jerseyChartUrl: optionalHttps("Link ukuran jersey"),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("registration_settings")
    .update({
      registration_fee: parsed.data.registrationFee,
      bank_account: parsed.data.bankAccount,
      notes: parsed.data.notes,
      whatsapp_group_url: parsed.data.whatsappGroupUrl,
      jersey_chart_url: parsed.data.jerseyChartUrl,
    })
    .eq("id", true);
  if (error) return { ok: false, message: "Tidak bisa menyimpan. Coba lagi." };

  refresh();
  return { ok: true, message: "Pengaturan disimpan." };
}

/** Admin mengubah nama, harga, keterangan, atau status satu paket. */
export async function savePackage(formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const parsed = z
    .object({
      id,
      name: requiredText("Nama paket", 2, 40),
      price: rupiah("Harga"),
      description: z
        .string()
        .trim()
        .max(500, "Keterangan maksimal 500 huruf."),
      active: z.literal("on").optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase
    .from("packages")
    .update({
      name: parsed.data.name,
      price: parsed.data.price,
      description: parsed.data.description,
      active: parsed.data.active === "on",
    })
    .eq("id", parsed.data.id);
  if (error) return { ok: false, message: "Tidak bisa menyimpan. Coba lagi." };

  refresh();
  return { ok: true, message: "Paket disimpan." };
}
