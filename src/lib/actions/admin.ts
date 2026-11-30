"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// ID memakai z.guid(), bukan z.uuid(): data contoh memakai UUID turunan md5
// yang tidak lolos pengecekan versi UUID yang ketat.
const id = z.guid();
const gender = z.enum(["male", "female"]);
const name = z
  .string()
  .trim()
  .min(2, "Nama minimal 2 huruf.")
  .max(80, "Nama maksimal 80 huruf.");
const activeFlag = z.enum(["true", "false"]).transform((v) => v === "true");
const optionalText = z
  .string()
  .trim()
  .max(80)
  .transform((v) => v || null);
const optionalPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[^\d]/g, ""))
  .refine((v) => v === "" || (v.length >= 9 && v.length <= 15), {
    message: "Nomor WA tidak valid.",
  })
  // Simpan dalam format internasional supaya bisa dipakai di link wa.me.
  .transform((v) => (v === "" ? null : v.startsWith("0") ? `62${v.slice(1)}` : v));

const DB_ERRORS: Record<string, string> = {
  gender_mismatch: "Gender coach harus sama dengan gender murid.",
  slot_full: "Slot ini sudah penuh.",
  session_full_makeup:
    "Ada sesi mendatang di slot ini yang sudah penuh karena anak pengganti.",
  not_allowed: "Hanya admin yang boleh melakukan ini.",
};

function dbError(error: { code?: string; message: string }): ActionResult {
  const known = DB_ERRORS[error.message.trim()];
  if (known) return { ok: false, message: known };
  if (error.code === "23505") {
    return { ok: false, message: "Data yang sama sudah ada." };
  }
  if (error.code === "23503") {
    return {
      ok: false,
      message: "Data ini masih dipakai di tempat lain, jadi tidak bisa diubah.",
    };
  }
  return { ok: false, message: "Tidak bisa menyimpan. Coba lagi." };
}

function invalid(error: z.ZodError): ActionResult {
  return {
    ok: false,
    message: error.issues[0]?.message ?? "Isian tidak valid.",
  };
}

/** Klien Supabase setelah memastikan pemanggilnya admin. RLS tetap berlaku. */
async function adminClient() {
  const user = await requireRole("admin");
  return { supabase: await createClient(), user };
}

function done(message?: string): ActionResult {
  refresh();
  return { ok: true, message };
}

// --- Coach -----------------------------------------------------------------

export async function createCoach(formData: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ name, gender })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { supabase } = await adminClient();
  const { error } = await supabase.from("coaches").insert(parsed.data);
  if (error) return dbError(error);
  return done(`${parsed.data.name} ditambahkan.`);
}

export async function setCoachActive(formData: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ id, active: activeFlag })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { supabase } = await adminClient();
  const { error } = await supabase
    .from("coaches")
    .update({ active: parsed.data.active })
    .eq("id", parsed.data.id);
  if (error) return dbError(error);
  return done();
}

// --- Murid -----------------------------------------------------------------

export async function createStudent(formData: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ name, gender })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { supabase } = await adminClient();
  const { error } = await supabase.from("students").insert(parsed.data);
  if (error) return dbError(error);
  return done(`${parsed.data.name} ditambahkan. Atur slot tetapnya di daftar.`);
}

export async function setStudentActive(
  formData: FormData,
): Promise<ActionResult> {
  const parsed = z
    .object({ id, active: activeFlag })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { supabase } = await adminClient();
  const { error } = await supabase
    .from("students")
    .update({ active: parsed.data.active })
    .eq("id", parsed.data.id);
  if (error) return dbError(error);
  return done();
}

/** Memindahkan murid ke slot tetap lain, atau mengeluarkannya dari slot. */
export async function setStudentSlot(formData: FormData): Promise<ActionResult> {
  const parsed = z
    .object({
      studentId: id,
      slotId: z.union([id, z.literal("").transform(() => null)]),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { supabase } = await adminClient();
  const { error } = await supabase.rpc("set_student_slot", {
    p_student_id: parsed.data.studentId,
    // Tipe hasil generate menandai parameter ini wajib, padahal fungsi
    // database menerima null sebagai "tanpa slot".
    p_slot_id: parsed.data.slotId as string,
  });
  if (error) return dbError(error);
  return done("Slot tetap disimpan.");
}

/** Membuat QR baru untuk murid. QR lama langsung tidak berlaku. */
export async function regenerateQrToken(
  formData: FormData,
): Promise<ActionResult> {
  const parsed = z.object({ id }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { supabase } = await adminClient();
  const { error } = await supabase.rpc("regenerate_qr_token", {
    p_student_id: parsed.data.id,
  });
  if (error) return dbError(error);
  return done("QR baru dibuat. QR lama sudah tidak berlaku.");
}

// --- Slot ------------------------------------------------------------------

export async function createSlot(formData: FormData): Promise<ActionResult> {
  const parsed = z
    .object({
      coachId: id,
      dayOfWeek: z.coerce.number().int().min(0).max(6),
      startTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Jam tidak valid."),
      capacity: z.coerce
        .number()
        .int()
        .min(1, "Kapasitas minimal 1.")
        .max(20, "Kapasitas maksimal 20."),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { supabase } = await adminClient();
  const { error } = await supabase.from("slots").insert({
    coach_id: parsed.data.coachId,
    day_of_week: parsed.data.dayOfWeek,
    start_time: parsed.data.startTime,
    capacity: parsed.data.capacity,
  });
  if (error) {
    return error.code === "23505"
      ? { ok: false, message: "Coach ini sudah punya slot di hari dan jam itu." }
      : dbError(error);
  }
  return done("Slot ditambahkan. Sesinya langsung dibuat sampai 6 minggu ke depan.");
}

export async function setSlotActive(formData: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ id, active: activeFlag })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { supabase } = await adminClient();
  const { error } = await supabase
    .from("slots")
    .update({ active: parsed.data.active })
    .eq("id", parsed.data.id);
  if (error) return dbError(error);
  return done();
}

export async function refreshSchedule(): Promise<ActionResult> {
  const { supabase } = await adminClient();
  const { data, error } = await supabase.rpc("refresh_schedule");
  if (error) return dbError(error);

  const summary = data[0];
  const changes = [
    summary?.sessions_created ? `${summary.sessions_created} sesi baru` : null,
    summary?.bookings_created ? `${summary.bookings_created} booking baru` : null,
    summary?.bookings_removed
      ? `${summary.bookings_removed} booking dihapus`
      : null,
  ].filter(Boolean);

  return done(
    changes.length > 0
      ? `Jadwal diperbarui: ${changes.join(", ")}.`
      : "Jadwal sudah yang terbaru.",
  );
}

// --- Pembayaran ------------------------------------------------------------

/** Menandai lunas atau belum untuk satu murid di satu bulan ("YYYY-MM"). */
export async function setPayment(formData: FormData): Promise<ActionResult> {
  const parsed = z
    .object({
      studentId: id,
      period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Bulan tidak valid."),
      paid: activeFlag,
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { supabase, user } = await adminClient();
  const { error } = await supabase.from("payments").upsert(
    {
      student_id: parsed.data.studentId,
      period: `${parsed.data.period}-01`,
      status: parsed.data.paid ? "paid" : "unpaid",
      paid_at: parsed.data.paid ? new Date().toISOString() : null,
      marked_by: user.id,
    },
    { onConflict: "student_id,period" },
  );
  if (error) return dbError(error);
  return done();
}

// --- Undangan --------------------------------------------------------------

export async function createInvite(formData: FormData): Promise<ActionResult> {
  const parsed = z
    .discriminatedUnion("kind", [
      z.object({
        kind: z.literal("coach"),
        coachId: id,
        recipientPhone: optionalPhone,
      }),
      z.object({
        kind: z.literal("parent"),
        studentId: id,
        recipientName: optionalText,
        recipientPhone: optionalPhone,
      }),
    ])
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);
  const input = parsed.data;

  const { supabase, user } = await adminClient();

  if (input.kind === "coach") {
    const { data: coach } = await supabase
      .from("coaches")
      .select("name, profile_id")
      .eq("id", input.coachId)
      .maybeSingle();
    if (!coach) return { ok: false, message: "Coach tidak ditemukan." };
    if (coach.profile_id) {
      return { ok: false, message: "Coach ini sudah punya akun." };
    }

    const { error } = await supabase.from("invites").insert({
      role: "coach",
      coach_id: input.coachId,
      recipient_name: coach.name,
      recipient_phone: input.recipientPhone,
      created_by: user.id,
    });
    if (error) return dbError(error);
    return done("Link undangan dibuat.");
  }

  const { data: student } = await supabase
    .from("students")
    .select("name")
    .eq("id", input.studentId)
    .maybeSingle();
  if (!student) return { ok: false, message: "Murid tidak ditemukan." };

  const { data: invite, error } = await supabase
    .from("invites")
    .insert({
      role: "parent",
      recipient_name: input.recipientName ?? `Orang tua ${student.name}`,
      recipient_phone: input.recipientPhone,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error) return dbError(error);

  const { error: linkError } = await supabase
    .from("invite_students")
    .insert({ invite_id: invite.id, student_id: input.studentId });
  if (linkError) {
    // Undangan tanpa anak tidak berguna, jadi dibatalkan lagi.
    await supabase.from("invites").delete().eq("id", invite.id);
    return dbError(linkError);
  }
  return done("Link undangan dibuat.");
}

/** Membatalkan undangan yang belum diterima. */
export async function revokeInvite(formData: FormData): Promise<ActionResult> {
  const parsed = z.object({ id }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return invalid(parsed.error);

  const { supabase } = await adminClient();
  const { error } = await supabase
    .from("invites")
    .delete()
    .eq("id", parsed.data.id)
    .is("claimed_by", null);
  if (error) return dbError(error);
  return done();
}
