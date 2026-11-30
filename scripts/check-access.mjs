// Menguji aturan akses (RLS, hak kolom, aturan pendaftaran slot) lewat API
// publik Supabase, sebagai tamu, orang tua, coach, dan admin demo.
//
// Butuh data demo: npm run demo:setup && npm run db:seed.
// Angka yang dicek (32 murid, 30 slot, 3 undangan) mengikuti data demo itu.
// Pengujian jadwal memindahkan satu murid demo lalu mengembalikannya.
// Tidak mencetak rahasia. Jangan dijalankan ke database berisi data nyata.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const envPath = resolve(dirname(fileURLToPath(import.meta.url)), "../.env.local");

const env = Object.fromEntries(
  readFileSync(envPath, "utf8").split("\n").filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const url = env.NEXT_PUBLIC_SUPABASE_URL, key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const results = [];
const check = (name, pass, detail = "") => results.push({ name, pass, detail });

async function as(email) {
  const c = createClient(url, key, { auth: { persistSession: false } });
  if (email) {
    const { error } = await c.auth.signInWithPassword({ email, password: env.DEMO_LOGIN_PASSWORD });
    if (error) throw new Error(`login ${email}: ${error.message}`);
  }
  return c;
}
const count = async (c, table) => {
  const { count, error } = await c.from(table).select("*", { count: "exact", head: true });
  return error ? `ERR ${error.code}` : count;
};

// Tanpa login
const anon = await as(null);
for (const t of ["students", "coaches", "profiles", "invites", "slots"]) {
  const n = await count(anon, t);
  check(`anon tidak bisa baca ${t}`, n === 0 || String(n).startsWith("ERR"), String(n));
}
{
  const { error } = await anon.rpc("claim_invite", { p_token: "x" });
  check("anon tidak bisa claim_invite", Boolean(error), error?.code ?? "tanpa error");
  const { data, error: e2 } = await anon.rpc("invite_preview", { p_token: "tidak-ada" });
  check("anon invite_preview token salah = kosong", !e2 && data.length === 0, e2?.message ?? `${data?.length} baris`);
}

// Orang tua
const parent = await as("demo-ortu@bsplash.test");
check("parent hanya lihat 2 anak", (await count(parent, "students")) === 2, String(await count(parent, "students")));
check("parent hanya lihat 2 enrollment", (await count(parent, "enrollments")) === 2, String(await count(parent, "enrollments")));
check("parent tidak lihat undangan", (await count(parent, "invites")) === 0, String(await count(parent, "invites")));
check("parent hanya lihat profil sendiri", (await count(parent, "profiles")) === 1, String(await count(parent, "profiles")));
check("parent lihat jadwal (slots)", (await count(parent, "slots")) === 30, String(await count(parent, "slots")));
{
  const { data: me } = await parent.auth.getUser();
  const { error } = await parent.from("profiles").update({ role: "admin" }).eq("id", me.user.id);
  check("parent tidak bisa menaikkan peran sendiri", Boolean(error), error?.code ?? "TANPA ERROR");
  const { data: after } = await parent.from("profiles").select("role").eq("id", me.user.id).single();
  check("peran parent tetap parent", after?.role === "parent", String(after?.role));
  const { error: e2 } = await parent.from("profiles").update({ phone: "0800000000" }).eq("id", me.user.id);
  check("parent bisa ubah nomor HP sendiri", !e2, e2?.message ?? "ok");
  await parent.from("profiles").update({ phone: null }).eq("id", me.user.id);
  const { error: e3 } = await parent.from("students").insert({ name: "Uji", gender: "male" });
  check("parent tidak bisa tambah murid", Boolean(e3), e3?.code ?? "TANPA ERROR");
  const { data: upd } = await parent.from("students").update({ name: "Diubah" }).neq("id", "00000000-0000-0000-0000-000000000000").select("id");
  check("parent tidak bisa ubah murid", (upd?.length ?? 0) === 0, `${upd?.length} baris berubah`);
  const { error: e4 } = await parent.from("guardians").insert({ profile_id: me.user.id, student_id: "00000000-0000-0000-0000-000000000000" });
  check("parent tidak bisa menautkan anak sendiri", Boolean(e4), e4?.code ?? "TANPA ERROR");
}

// Coach
const coach = await as("demo-coach@bsplash.test");
check("coach lihat semua murid", (await count(coach, "students")) === 32, String(await count(coach, "students")));
check("coach tidak lihat undangan", (await count(coach, "invites")) === 0, String(await count(coach, "invites")));
check("coach tidak lihat pembayaran orang", (await count(coach, "payments")) === 0, String(await count(coach, "payments")));
{
  const { error } = await coach.from("coaches").insert({ name: "Uji", gender: "male" });
  check("coach tidak bisa tambah coach", Boolean(error), error?.code ?? "TANPA ERROR");
}

// Admin
const admin = await as("demo-admin@bsplash.test");
check("admin lihat semua murid", (await count(admin, "students")) === 32, String(await count(admin, "students")));
check("admin lihat 3 undangan", (await count(admin, "invites")) === 3, String(await count(admin, "invites")));
check("admin lihat semua profil", (await count(admin, "profiles")) === 4, String(await count(admin, "profiles")));
{
  // Aturan gender dan kapasitas (dibatalkan lagi setelah diuji).
  const { data: fullSlot } = await admin.from("slots").select("id, coaches!inner(name)").eq("coaches.name", "Coach Aisyah").eq("day_of_week", 6).eq("start_time", "08:00:00").single();
  const { data: boy } = await admin.from("students").select("id").eq("name", "Zaki").single();
  const { data: girl } = await admin.from("students").select("id").eq("name", "Zahira").single();
  const r1 = await admin.from("enrollments").insert({ student_id: boy.id, slot_id: fullSlot.id });
  check("murid laki-laki ditolak di slot coach perempuan", r1.error?.message === "gender_mismatch", r1.error?.message ?? "TANPA ERROR");
  const r2 = await admin.from("enrollments").insert({ student_id: girl.id, slot_id: fullSlot.id });
  check("slot penuh menolak anak ke-6", r2.error?.message === "slot_full", r2.error?.message ?? "TANPA ERROR");
}

// --- Jadwal (tahap 1) -------------------------------------------------------

const distinctStudents = async (c) => {
  const { data } = await c.from("bookings").select("student_id");
  return new Set((data ?? []).map((b) => b.student_id)).size;
};
check("parent hanya lihat booking 2 anaknya", (await distinctStudents(parent)) === 2, String(await distinctStudents(parent)));
check("coach lihat booking semua murid", (await distinctStudents(coach)) === 32, String(await distinctStudents(coach)));
check("parent bisa baca sesi", (await count(parent, "sessions")) > 0, String(await count(parent, "sessions")));
{
  const { data: late } = await admin.from("sessions").select("session_date");
  const fifthWeek = (late ?? []).filter((s) => Number(s.session_date.slice(8)) > 28).length;
  check("tidak ada sesi di minggu kelima (tanggal 29+)", fifthWeek === 0, `${fifthWeek} sesi`);

  for (const [who, client] of [["parent", parent], ["coach", coach]]) {
    const r = await client.rpc("refresh_schedule");
    check(`${who} tidak bisa refresh_schedule`, r.error?.message === "not_allowed", r.error?.message ?? "TANPA ERROR");
    const s = await client.rpc("set_student_slot", { p_student_id: "00000000-0000-0000-0000-000000000000", p_slot_id: null });
    check(`${who} tidak bisa set_student_slot`, s.error?.message === "not_allowed", s.error?.message ?? "TANPA ERROR");
  }

  const refreshed = await admin.rpc("refresh_schedule");
  const r0 = refreshed.data?.[0];
  check("refresh_schedule kedua kali tidak mengubah apa pun", !refreshed.error && r0.sessions_created === 0 && r0.bookings_created === 0 && r0.bookings_removed === 0, refreshed.error?.message ?? JSON.stringify(r0));
}
{
  // Memindahkan slot tetap: booking mendatang ikut pindah, dan kegagalan
  // tidak meninggalkan murid tanpa slot. Di akhir, murid dikembalikan.
  const slotOf = async (coachName, day) =>
    (await admin.from("slots").select("id, coaches!inner(name)").eq("coaches.name", coachName).eq("day_of_week", day).eq("start_time", "08:00:00").single()).data.id;
  const { data: girl } = await admin.from("students").select("id, enrollments(slot_id)").eq("name", "Zahira").is("enrollments.end_date", null).single();
  const { data: boy } = await admin.from("students").select("id, enrollments(slot_id)").eq("name", "Zaki").is("enrollments.end_date", null).single();
  const original = girl.enrollments[0].slot_id;
  const sunday = await slotOf("Coach Zahra", 0);
  const fullSlot = await slotOf("Coach Aisyah", 6);

  const daysOf = async (studentId) => {
    const { data } = await admin.from("bookings").select("status, sessions(session_date)").eq("student_id", studentId).eq("status", "booked");
    const days = (data ?? []).map((b) => new Date(`${b.sessions.session_date}T00:00:00Z`).getUTCDay());
    return { total: days.length, saturday: days.filter((d) => d === 6).length, sunday: days.filter((d) => d === 0).length };
  };
  const currentSlot = async (studentId) =>
    (await admin.from("enrollments").select("slot_id").eq("student_id", studentId).is("end_date", null).maybeSingle()).data?.slot_id ?? null;

  const before = await daysOf(girl.id);
  check("sebelum pindah: semua booking di hari Sabtu", before.total > 0 && before.saturday === before.total, JSON.stringify(before));

  const moved = await admin.rpc("set_student_slot", { p_student_id: girl.id, p_slot_id: sunday });
  const after = await daysOf(girl.id);
  check("pindah slot: booking ikut pindah ke Minggu", !moved.error && after.sunday === after.total && after.total === before.total, moved.error?.message ?? JSON.stringify(after));

  const toFull = await admin.rpc("set_student_slot", { p_student_id: girl.id, p_slot_id: fullSlot });
  check("pindah ke slot penuh ditolak", toFull.error?.message === "slot_full", toFull.error?.message ?? "TANPA ERROR");
  check("gagal pindah tidak menghapus slot lama", (await currentSlot(girl.id)) === sunday, String(await currentSlot(girl.id)));

  const wrongGender = await admin.rpc("set_student_slot", { p_student_id: boy.id, p_slot_id: sunday });
  check("pindah ke coach beda gender ditolak", wrongGender.error?.message === "gender_mismatch", wrongGender.error?.message ?? "TANPA ERROR");
  check("murid itu tetap di slot lamanya", (await currentSlot(boy.id)) === boy.enrollments[0].slot_id, String(await currentSlot(boy.id)));

  const removed = await admin.rpc("set_student_slot", { p_student_id: girl.id, p_slot_id: null });
  const none = await daysOf(girl.id);
  check("tanpa slot: booking mendatang dihapus", !removed.error && none.total === 0, removed.error?.message ?? JSON.stringify(none));

  const back = await admin.rpc("set_student_slot", { p_student_id: girl.id, p_slot_id: original });
  const restored = await daysOf(girl.id);
  check("kembali ke slot awal: booking Sabtu pulih", !back.error && restored.saturday === before.total && restored.total === before.total, back.error?.message ?? JSON.stringify(restored));

  // Bersihkan riwayat pendaftaran yang dibuat pengujian ini.
  await admin.from("enrollments").delete().eq("student_id", girl.id).not("end_date", "is", null);
}

// --- Absensi (tahap 2) ------------------------------------------------------
{
  // Sesi sementara untuk hari ini dan kemarin, dihapus lagi di akhir.
  const jakartaDate = (offsetDays = 0) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(Date.now() + offsetDays * 86400000));
  const today = jakartaDate(0);
  const yesterday = jakartaDate(-1);

  const coachId = async (name) => (await admin.from("coaches").select("id").eq("name", name).single()).data.id;
  const student = async (name) => (await admin.from("students").select("id, qr_token").eq("name", name).single()).data;
  const makeSession = async (coachName, date, studentIds) => {
    const { data: session, error } = await admin.from("sessions")
      .insert({ coach_id: await coachId(coachName), session_date: date, start_time: "07:00" }).select("id").single();
    if (error) throw new Error(`buat sesi uji: ${error.message}`);
    await admin.from("bookings").insert(studentIds.map((id) => ({ session_id: session.id, student_id: id })));
    return session.id;
  };
  const bookingOf = async (sessionId, studentId) =>
    (await admin.from("bookings").select("id, status, check_in_method, checked_in_at").eq("session_id", sessionId).eq("student_id", studentId).single()).data;
  const scan = async (client, token, sessionId) => {
    const { data, error } = await client.rpc("check_in", { p_qr_token: token, p_session_id: sessionId });
    return error ? { result: `ERR ${error.message}` } : data[0];
  };

  const alya = await student("Alya");
  const balqis = await student("Balqis");
  const dinda = await student("Dinda");
  const created = [];
  try {
    const sessionA = await makeSession("Coach Aisyah", today, [alya.id, balqis.id]);
    created.push(sessionA);
    const sessionB = await makeSession("Coach Hana", today, [dinda.id]);
    created.push(sessionB);
    const sessionPast = await makeSession("Coach Aisyah", yesterday, [alya.id]);
    created.push(sessionPast);
    const { data: future } = await admin.from("sessions").select("id").gt("session_date", today).order("session_date").limit(1).single();

    check("parent tidak bisa check_in", (await scan(parent, alya.qr_token, sessionA)).result === "ERR not_allowed", (await scan(parent, alya.qr_token, sessionA)).result);

    const first = await scan(coach, alya.qr_token, sessionA);
    const afterScan = await bookingOf(sessionA, alya.id);
    check("scan QR mencatat hadir", first.result === "checked_in" && first.student_name === "Alya" && afterScan.status === "attended" && afterScan.check_in_method === "qr" && Boolean(afterScan.checked_in_at), `${first.result} / ${afterScan.status} / ${afterScan.check_in_method}`);
    check("scan kedua kali: sudah tercatat", (await scan(coach, alya.qr_token, sessionA)).result === "already_checked_in", (await scan(coach, alya.qr_token, sessionA)).result);

    const wrong = await scan(coach, dinda.qr_token, sessionA);
    check("anak dari sesi lain ditolak dan diarahkan", wrong.result === "not_in_session" && wrong.other_coach_name === "Coach Hana", `${wrong.result} / ${wrong.other_coach_name}`);
    check("QR tidak dikenal", (await scan(coach, "0".repeat(32), sessionA)).result === "unknown_qr", (await scan(coach, "0".repeat(32), sessionA)).result);
    check("sesi mendatang belum bisa diabsen", (await scan(coach, alya.qr_token, future.id)).result === "session_not_today", (await scan(coach, alya.qr_token, future.id)).result);

    const balqisBooking = await bookingOf(sessionA, balqis.id);
    const denied = await parent.rpc("check_in_manual", { p_booking_id: balqisBooking.id });
    check("parent tidak bisa absen manual", denied.error?.message === "not_allowed", denied.error?.message ?? "TANPA ERROR");
    const manual = await coach.rpc("check_in_manual", { p_booking_id: balqisBooking.id });
    const afterManual = await bookingOf(sessionA, balqis.id);
    check("absen manual mencatat hadir", !manual.error && afterManual.status === "attended" && afterManual.check_in_method === "manual", manual.error?.message ?? `${afterManual.status} / ${afterManual.check_in_method}`);
    const undo = await coach.rpc("undo_check_in", { p_booking_id: balqisBooking.id });
    const afterUndo = await bookingOf(sessionA, balqis.id);
    check("batalkan absen hari ini: kembali terjadwal", !undo.error && afterUndo.status === "booked" && afterUndo.checked_in_at === null, undo.error?.message ?? afterUndo.status);

    const pastBooking = await bookingOf(sessionPast, alya.id);
    const coachPast = await coach.rpc("check_in_manual", { p_booking_id: pastBooking.id });
    check("coach tidak bisa mengabsen sesi kemarin", coachPast.error?.message === "session_not_today", coachPast.error?.message ?? "TANPA ERROR");
    check("scan coach di sesi kemarin ditolak", (await scan(coach, alya.qr_token, sessionPast)).result === "session_not_today", (await scan(coach, alya.qr_token, sessionPast)).result);
    const adminPast = await admin.rpc("check_in_manual", { p_booking_id: pastBooking.id });
    check("admin bisa mengoreksi sesi kemarin", !adminPast.error && (await bookingOf(sessionPast, alya.id)).status === "attended", adminPast.error?.message ?? (await bookingOf(sessionPast, alya.id)).status);
    const adminUndo = await admin.rpc("undo_check_in", { p_booking_id: pastBooking.id });
    check("batalkan absen sesi kemarin: jadi tidak hadir", !adminUndo.error && (await bookingOf(sessionPast, alya.id)).status === "missed", adminUndo.error?.message ?? (await bookingOf(sessionPast, alya.id)).status);

    const month = { p_from: `${today.slice(0, 8)}01`, p_to: today };
    const parentRecap = await parent.rpc("attendance_recap", month);
    check("rekap orang tua hanya berisi anaknya", !parentRecap.error && parentRecap.data.length > 0 && parentRecap.data.every((r) => ["Ahmad", "Alya"].includes(r.student_name)), parentRecap.error?.message ?? parentRecap.data.map((r) => r.student_name).join(","));
    const adminRecap = await admin.rpc("attendance_recap", month);
    const alyaRow = adminRecap.data?.find((r) => r.student_name === "Alya");
    check("rekap admin menghitung kehadiran", !adminRecap.error && alyaRow?.attended >= 1, adminRecap.error?.message ?? JSON.stringify(alyaRow));

    for (const [who, client] of [["parent", parent], ["coach", coach]]) {
      const r = await client.rpc("regenerate_qr_token", { p_student_id: dinda.id });
      check(`${who} tidak bisa membuat QR baru`, r.error?.message === "not_allowed", r.error?.message ?? "TANPA ERROR");
    }
    const regen = await admin.rpc("regenerate_qr_token", { p_student_id: dinda.id });
    const dindaNew = await student("Dinda");
    check("admin membuat QR baru", !regen.error && dindaNew.qr_token !== dinda.qr_token, regen.error?.message ?? (dindaNew.qr_token !== dinda.qr_token ? "token berubah" : "token tidak berubah"));
    check("QR lama tidak berlaku lagi", (await scan(coach, dinda.qr_token, sessionB)).result === "unknown_qr", (await scan(coach, dinda.qr_token, sessionB)).result);
    check("QR baru berlaku", (await scan(coach, dindaNew.qr_token, sessionB)).result === "checked_in", "lihat hasil scan");
  } finally {
    for (const id of created) await admin.from("sessions").delete().eq("id", id);
  }
}

for (const r of results) console.log(`${r.pass ? "LULUS" : "GAGAL"}  ${r.name}  [${r.detail}]`);
console.log(`\n${results.filter((r) => r.pass).length}/${results.length} lulus`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
