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
  // Aturan kapasitas slot.
  const { data: fullSlot } = await admin.from("slots").select("id, coaches!inner(name)").eq("coaches.name", "Coach Aisyah").eq("day_of_week", 6).eq("start_time", "08:00:00").single();
  const { data: girl } = await admin.from("students").select("id").eq("name", "Zahira").single();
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

  // Coach bebas dipilih: murid laki-laki boleh masuk ke slot coach perempuan.
  const crossGender = await admin.rpc("set_student_slot", { p_student_id: boy.id, p_slot_id: sunday });
  check("murid boleh pindah ke slot coach beda gender", !crossGender.error && (await currentSlot(boy.id)) === sunday, crossGender.error?.message ?? "ok");
  const boyBack = await admin.rpc("set_student_slot", { p_student_id: boy.id, p_slot_id: boy.enrollments[0].slot_id });
  check("murid itu bisa kembali ke slot lamanya", !boyBack.error && (await currentSlot(boy.id)) === boy.enrollments[0].slot_id, boyBack.error?.message ?? "ok");

  const removed = await admin.rpc("set_student_slot", { p_student_id: girl.id, p_slot_id: null });
  const none = await daysOf(girl.id);
  check("tanpa slot: booking mendatang dihapus", !removed.error && none.total === 0, removed.error?.message ?? JSON.stringify(none));

  const back = await admin.rpc("set_student_slot", { p_student_id: girl.id, p_slot_id: original });
  const restored = await daysOf(girl.id);
  check("kembali ke slot awal: booking Sabtu pulih", !back.error && restored.saturday === before.total && restored.total === before.total, back.error?.message ?? JSON.stringify(restored));

  // Bersihkan riwayat pendaftaran yang dibuat pengujian ini.
  await admin.from("enrollments").delete().in("student_id", [girl.id, boy.id]).not("end_date", "is", null);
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

// --- Reschedule dan pembatalan sesi (tahap 3) ---------------------------------
{
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
  const ZERO = "00000000-0000-0000-0000-000000000000";

  const studentByName = async (name) => (await admin.from("students").select("id").eq("name", name).single()).data;
  const firstBooking = async (studentId) => {
    const { data } = await admin.from("bookings").select("id, status, session_id, sessions(session_date)").eq("student_id", studentId).eq("status", "booked");
    return data.filter((b) => b.sessions.session_date > today).sort((a, b) => a.sessions.session_date.localeCompare(b.sessions.session_date))[0];
  };
  const bookingById = async (id) => (id ? (await admin.from("bookings").select("id, status, kind").eq("id", id).maybeSingle()).data : null);
  const requestById = async (id) => (await admin.from("reschedule_requests").select("id, status, note, to_booking_id").eq("id", id).single()).data;
  const seatsTaken = async (sessionId) =>
    (await admin.from("bookings").select("status").eq("session_id", sessionId)).data.filter((b) => ["booked", "pending", "attended"].includes(b.status)).length;
  const request = (client, bookingId, sessionId) => client.rpc("request_reschedule", { p_booking_id: bookingId, p_target_session_id: sessionId });
  const err = (r) => r.error?.message ?? "TANPA ERROR";

  const created = [];
  try {
    const alya = await studentByName("Alya");
    const ahmad = await studentByName("Ahmad");
    const balqis = await studentByName("Balqis");
    const hafiz = await studentByName("Hafiz");
    const alyaB = await firstBooking(alya.id);
    const ahmadB = await firstBooking(ahmad.id);
    const balqisB = await firstBooking(balqis.id);
    const limit = addDays(alyaB.sessions.session_date, 14);

    // Pilihan sesi pengganti
    const opts = await parent.rpc("reschedule_options", { p_booking_id: alyaB.id });
    const genders = new Set((opts.data ?? []).map((o) => o.coach_gender));
    check("pilihan pengganti: coach laki-laki dan perempuan sama-sama ada", genders.has("male") && genders.has("female"), opts.error?.message ?? `${opts.data.length} pilihan, gender: ${[...genders].join("/")}`);
    check("pilihan pengganti: besok sampai 14 hari setelah sesi asal", opts.data.every((o) => o.session_date > today && o.session_date <= limit), `${opts.data[0]?.session_date} s.d. ${opts.data.at(-1)?.session_date}`);
    check("pilihan pengganti: semua masih punya kursi", opts.data.every((o) => o.seats_left > 0), String(Math.min(...opts.data.map((o) => o.seats_left))));
    check("pilihan pengganti: bukan sesi anak itu sendiri", !opts.data.some((o) => o.session_id === alyaB.session_id), "ok");
    check("coach tidak bisa melihat pilihan pengganti anak", err(await coach.rpc("reschedule_options", { p_booking_id: alyaB.id })) === "not_allowed", err(await coach.rpc("reschedule_options", { p_booking_id: alyaB.id })));

    // Siapa boleh mengajukan, dan aturan sesi tujuan
    // Sesi dengan tepat satu kursi tersisa, dipakai juga untuk uji rebutan kursi terakhir.
    const target = opts.data.find((o) => o.coach_name === "Coach Hana" && o.seats_left === 1) ?? opts.data.find((o) => o.seats_left === 1) ?? opts.data[0];
    check("coach tidak bisa mengajukan reschedule", err(await request(coach, alyaB.id, target.session_id)) === "not_allowed", err(await request(coach, alyaB.id, target.session_id)));
    // Coach bebas dipilih: Ahmad boleh mengajukan pindah ke sesi coach perempuan.
    const zahra = opts.data.find((o) => o.coach_name === "Coach Zahra");
    const cross = await request(parent, ahmadB.id, zahra.session_id);
    check("anak boleh mengajukan pindah ke coach beda gender", !cross.error, err(cross));
    if (!cross.error) await parent.rpc("withdraw_reschedule", { p_request_id: cross.data });
    const far = (await admin.from("sessions").select("id").gt("session_date", limit).order("session_date").limit(1)).data?.[0];
    if (far) check("sesi lebih dari 14 hari setelah asal ditolak", err(await request(parent, alyaB.id, far.id)) === "target_not_available", err(await request(parent, alyaB.id, far.id)));

    // H-1: booking di sesi hari ini tidak bisa dipindah. Sesi yang sama dipakai
    // untuk menguji scan pada kursi yang masih menunggu approval.
    const aisyah = (await admin.from("coaches").select("id").eq("name", "Coach Aisyah").single()).data.id;
    const todaySession = (await admin.from("sessions").insert({ coach_id: aisyah, session_date: today, start_time: "07:00" }).select("id").single()).data.id;
    created.push(todaySession);
    await admin.from("bookings").insert([
      { session_id: todaySession, student_id: alya.id, kind: "regular", status: "booked" },
      { session_id: todaySession, student_id: balqis.id, kind: "makeup", status: "pending" },
    ]);
    const todayBooking = (await admin.from("bookings").select("id").eq("session_id", todaySession).eq("student_id", alya.id).single()).data;
    check("pindah jadwal di hari sesi ditolak (H-1)", err(await request(parent, todayBooking.id, target.session_id)) === "too_late", err(await request(parent, todayBooking.id, target.session_id)));
    const balqisToken = (await admin.from("students").select("qr_token").eq("id", balqis.id).single()).data.qr_token;
    const pendingScan = await coach.rpc("check_in", { p_qr_token: balqisToken, p_session_id: todaySession });
    check("scan pada kursi yang belum disetujui: menunggu approval", pendingScan.data?.[0]?.result === "pending_approval", pendingScan.error?.message ?? pendingScan.data?.[0]?.result);

    // Kursi terakhir diperebutkan dua pengajuan bersamaan
    const lastSeat = target.seats_left === 1 ? target : null;
    if (lastSeat) {
      const race = await Promise.all([request(parent, alyaB.id, lastSeat.session_id), request(admin, balqisB.id, lastSeat.session_id)]);
      const wins = race.filter((r) => !r.error);
      const full = race.filter((r) => r.error?.message === "session_full");
      const capacity = (await admin.from("sessions").select("capacity").eq("id", lastSeat.session_id).single()).data.capacity;
      check("kursi terakhir hanya didapat satu anak", wins.length === 1 && full.length === 1 && (await seatsTaken(lastSeat.session_id)) === capacity, `menang ${wins.length}, penuh ${full.length}, terisi ${await seatsTaken(lastSeat.session_id)}/${capacity}`);

      const winner = race[0].error ? { client: admin, id: race[1].data } : { client: parent, id: race[0].data };
      const withdrawn = await winner.client.rpc("withdraw_reschedule", { p_request_id: winner.id });
      check("batalkan pengajuan: kursi yang ditahan dilepas", !withdrawn.error && (await seatsTaken(lastSeat.session_id)) === capacity - 1 && (await requestById(winner.id)).status === "withdrawn", err(withdrawn));
    } else {
      check("data demo punya sesi dengan satu kursi tersisa", false, "tidak ditemukan");
    }

    // Diajukan lalu disetujui
    const req = await request(parent, alyaB.id, target.session_id);
    const reqRow = req.error ? null : await requestById(req.data);
    check("pengajuan menahan kursi, booking asal belum berubah", !req.error && (await bookingById(reqRow.to_booking_id))?.status === "pending" && (await bookingById(alyaB.id)).status === "booked", err(req));
    check("pengajuan kedua untuk booking yang sama ditolak", err(await request(parent, alyaB.id, opts.data[1].session_id)) === "request_exists", err(await request(parent, alyaB.id, opts.data[1].session_id)));
    for (const [who, client] of [["parent", parent], ["coach", coach]]) {
      const denied = await client.rpc("decide_reschedule", { p_request_id: req.data, p_approve: true });
      check(`${who} tidak bisa menyetujui pengajuan`, err(denied) === "not_allowed", err(denied));
    }
    const approved = await admin.rpc("decide_reschedule", { p_request_id: req.data, p_approve: true });
    const newBooking = await bookingById(reqRow.to_booking_id);
    check("disetujui: booking asal dipindah, kursi baru terisi", !approved.error && (await bookingById(alyaB.id)).status === "moved" && newBooking.status === "booked" && newBooking.kind === "makeup", err(approved));
    check("keputusan tidak bisa diubah lagi", err(await admin.rpc("decide_reschedule", { p_request_id: req.data, p_approve: false })) === "request_not_pending", "ok");
    check("booking yang sudah dipindah tidak bisa diajukan lagi", err(await request(parent, alyaB.id, opts.data[1].session_id)) === "not_reschedulable", err(await request(parent, alyaB.id, opts.data[1].session_id)));

    // Murid tetap baru tidak boleh masuk ke slot yang sesinya penuh karena anak pengganti
    const targetSession = (await admin.from("sessions").select("slot_id, capacity").eq("id", target.session_id).single()).data;
    if ((await seatsTaken(target.session_id)) === targetSession.capacity) {
      const temp = (await admin.from("students").insert({ name: "Uji Tahap Tiga", gender: "female" }).select("id").single()).data;
      const enroll = await admin.rpc("set_student_slot", { p_student_id: temp.id, p_slot_id: targetSession.slot_id });
      check("slot dengan sesi penuh karena anak pengganti menolak murid tetap baru", err(enroll) === "session_full_makeup", err(enroll));
    }

    // Diajukan lalu ditolak
    const ahmadOpts = await parent.rpc("reschedule_options", { p_booking_id: ahmadB.id });
    const rejectReq = await request(parent, ahmadB.id, ahmadOpts.data[0].session_id);
    const rejectRow = await requestById(rejectReq.data);
    const rejected = await admin.rpc("decide_reschedule", { p_request_id: rejectReq.data, p_approve: false, p_note: "Coach berhalangan" });
    check("ditolak: kursi dilepas, booking asal tetap, catatan tersimpan", !rejected.error && (await bookingById(rejectRow.to_booking_id)) === null && (await bookingById(ahmadB.id)).status === "booked" && (await requestById(rejectReq.data)).note === "Coach berhalangan", err(rejected));

    // Pembatalan sesi oleh B-Splash
    const fajar = (await admin.from("sessions").select("id, coaches!inner(name)").eq("coaches.name", "Coach Fajar").eq("session_date", ahmadB.sessions.session_date).eq("start_time", "08:00:00").single()).data;
    const fajarBefore = await seatsTaken(fajar.id);
    const hold = await request(parent, ahmadB.id, fajar.id);
    const holdRow = await requestById(hold.data);
    check("coach tidak bisa membatalkan sesi", err(await coach.rpc("cancel_session", { p_session_id: fajar.id, p_reason: "hujan" })) === "not_allowed", "ok");
    check("pembatalan sesi butuh alasan", err(await admin.rpc("cancel_session", { p_session_id: fajar.id, p_reason: "   " })) === "reason_required", "ok");
    const cancelled = await admin.rpc("cancel_session", { p_session_id: fajar.id, p_reason: "Kolam dipakai lomba" });
    const fajarBookings = (await admin.from("bookings").select("status").eq("session_id", fajar.id)).data;
    check("sesi dibatalkan: anak yang terjadwal mendapat hak ganti", !cancelled.error && cancelled.data === fajarBefore && fajarBookings.every((b) => b.status === "cancelled"), cancelled.error?.message ?? `${cancelled.data} anak`);
    check("pengajuan yang menuju sesi itu ditolak otomatis", (await requestById(hold.data)).status === "rejected" && (await bookingById(holdRow.to_booking_id)) === null && (await bookingById(ahmadB.id)).status === "booked", (await requestById(hold.data)).status);
    check("sesi tidak bisa dibatalkan dua kali", err(await admin.rpc("cancel_session", { p_session_id: fajar.id, p_reason: "lagi" })) === "session_already_cancelled", "ok");

    const hafizB = (await admin.from("bookings").select("id").eq("session_id", fajar.id).eq("student_id", hafiz.id).single()).data;
    const hafizOpts = await admin.rpc("reschedule_options", { p_booking_id: hafizB.id });
    const makeup = await request(admin, hafizB.id, hafizOpts.data[0].session_id);
    const makeupOk = await admin.rpc("decide_reschedule", { p_request_id: makeup.data, p_approve: true });
    check("hak ganti dari sesi yang dibatalkan bisa dipakai", !makeup.error && !makeupOk.error && (await bookingById(hafizB.id)).status === "cancelled", err(makeup.error ? makeup : makeupOk));
    check("hak ganti hanya bisa dipakai sekali", err(await request(admin, hafizB.id, hafizOpts.data[1].session_id)) === "already_rescheduled", err(await request(admin, hafizB.id, hafizOpts.data[1].session_id)));
  } finally {
    // Kembalikan data demo seperti semula.
    await admin.from("reschedule_requests").delete().neq("id", ZERO);
    await admin.from("bookings").delete().eq("kind", "makeup");
    await admin.from("bookings").update({ status: "booked" }).in("status", ["moved", "cancelled"]);
    await admin.from("sessions").update({ status: "scheduled", cancel_reason: null, cancelled_at: null, cancelled_by: null }).eq("status", "cancelled");
    for (const id of created) await admin.from("sessions").delete().eq("id", id);
    await admin.from("students").delete().eq("name", "Uji Tahap Tiga");
  }
}

// --- Sesi satu jam, mulai tepat di jam ----------------------------------------
{
  const coachId = (await admin.from("coaches").select("id").eq("name", "Coach Zahra").single()).data.id;
  const halfHour = await admin.from("slots").insert({ coach_id: coachId, day_of_week: 3, start_time: "09:30" });
  check("slot yang mulai di tengah jam ditolak", halfHour.error?.code === "23514", halfHour.error?.code ?? "TANPA ERROR");
  const twoHours = await admin.from("slots").insert({ coach_id: coachId, day_of_week: 3, start_time: "10:00", duration_min: 120 });
  check("slot dua jam ditolak", twoHours.error?.code === "23514", twoHours.error?.code ?? "TANPA ERROR");
  const times = (await admin.from("sessions").select("start_time, duration_min")).data ?? [];
  check("semua sesi satu jam dan mulai tepat di jam", times.length > 0 && times.every((s) => s.start_time.endsWith(":00:00") && s.duration_min === 60), `${times.length} sesi`);
  await admin.from("slots").delete().eq("coach_id", coachId).eq("day_of_week", 3);
}

// --- Pembayaran (tahap 4) -----------------------------------------------------
{
  const period = `${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date()).slice(0, 7)}-01`;
  const idOf = async (name) => (await admin.from("students").select("id").eq("name", name).single()).data.id;
  const alya = await idOf("Alya");
  const bilal = await idOf("Bilal");
  const onConflict = { onConflict: "student_id,period" };
  try {
    const byParent = await parent.from("payments").upsert({ student_id: alya, period, status: "paid" }, onConflict);
    check("parent tidak bisa menandai lunas", Boolean(byParent.error), byParent.error?.code ?? "TANPA ERROR");
    const byCoach = await coach.from("payments").insert({ student_id: alya, period, status: "paid" });
    check("coach tidak bisa menandai lunas", Boolean(byCoach.error), byCoach.error?.code ?? "TANPA ERROR");

    const paidAt = new Date().toISOString();
    const byAdmin = await admin.from("payments").upsert([
      { student_id: alya, period, status: "paid", paid_at: paidAt },
      { student_id: bilal, period, status: "paid", paid_at: paidAt },
    ], onConflict);
    check("admin bisa menandai lunas", !byAdmin.error, byAdmin.error?.message ?? "ok");

    const seen = await parent.from("payments").select("student_id").eq("period", period);
    check("parent hanya melihat pembayaran anaknya", !seen.error && seen.data.length === 1 && seen.data[0].student_id === alya, seen.error?.message ?? `${seen.data.length} baris`);
    check("coach tidak melihat pembayaran", (await count(coach, "payments")) === 0, String(await count(coach, "payments")));

    const undone = await admin.from("payments").upsert({ student_id: alya, period, status: "unpaid", paid_at: null }, onConflict);
    const rows = (await admin.from("payments").select("status").eq("student_id", alya).eq("period", period)).data;
    check("membatalkan lunas memperbarui baris yang sama", !undone.error && rows.length === 1 && rows[0].status === "unpaid", undone.error?.message ?? `${rows.length} baris, ${rows[0]?.status}`);

    const midMonth = await admin.from("payments").insert({ student_id: alya, period: `${period.slice(0, 8)}15`, status: "paid" });
    check("periode pembayaran harus tanggal 1", Boolean(midMonth.error), midMonth.error?.code ?? "TANPA ERROR");
  } finally {
    await admin.from("payments").delete().in("student_id", [alya, bilal]);
  }
}

// --- Event (banner) -------------------------------------------------------------
{
  const jakartaDate = (offsetDays = 0) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(Date.now() + offsetDays * 86400000));
  const today = jakartaDate(0);
  const newcomer = await as("demo-baru@bsplash.test");
  const titles = (c) => c.from("events").select("title").like("title", "Uji Event%").then((r) => (r.data ?? []).map((e) => e.title).sort());
  const imagePath = "00000000-0000-4000-8000-0000000000e1.jpg";
  const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" });
  try {
    const anonEvents = await count(anon, "events");
    check("anon tidak bisa baca event", anonEvents === 0 || String(anonEvents).startsWith("ERR"), String(anonEvents));
    for (const [who, client] of [["parent", parent], ["coach", coach], ["akun tanpa peran", newcomer]]) {
      const r = await client.from("events").insert({ title: "Uji Event Liar", show_until: today });
      check(`${who} tidak bisa membuat event`, Boolean(r.error), r.error?.code ?? "TANPA ERROR");
    }

    const made = await admin.from("events").insert([
      { title: "Uji Event Tampil", show_until: jakartaDate(7), published: true },
      { title: "Uji Event Hari Ini", show_until: today, published: true },
      { title: "Uji Event Sembunyi", show_until: jakartaDate(7), published: false },
      { title: "Uji Event Lewat", show_until: jakartaDate(-1), published: true },
    ]);
    check("admin bisa membuat event", !made.error, made.error?.message ?? "ok");
    check("admin melihat semua event, termasuk yang tidak tampil", (await titles(admin)).length === 4, (await titles(admin)).join(","));
    for (const [who, client] of [["parent", parent], ["coach", coach]]) {
      const seen = await titles(client);
      check(`${who} hanya melihat event yang sedang tampil`, seen.join(",") === "Uji Event Hari Ini,Uji Event Tampil", seen.join(","));
    }

    const hidden = await parent.from("events").update({ published: false }).like("title", "Uji Event%").select("id");
    check("parent tidak bisa mengubah event", (hidden.data?.length ?? 0) === 0, `${hidden.data?.length ?? hidden.error?.code} baris`);
    const wiped = await coach.from("events").delete().like("title", "Uji Event%").select("id");
    check("coach tidak bisa menghapus event", (wiped.data?.length ?? 0) === 0, `${wiped.data?.length ?? wiped.error?.code} baris`);

    const badLink = await admin.from("events").insert({ title: "Uji Event Link", show_until: today, link_url: "javascript:alert(1)" });
    check("link event harus https", badLink.error?.code === "23514", badLink.error?.code ?? "TANPA ERROR");
    const badDates = await admin.from("events").insert({ title: "Uji Event Tanggal", show_until: today, starts_on: today, ends_on: jakartaDate(-1) });
    check("tanggal selesai event tidak boleh sebelum mulai", badDates.error?.code === "23514", badDates.error?.code ?? "TANPA ERROR");
    const badImage = await admin.from("events").insert({ title: "Uji Event Gambar", show_until: today, image_path: "../rahasia.jpg", image_width: 10, image_height: 10 });
    check("nama file gambar event harus berpola aman", badImage.error?.code === "23514", badImage.error?.code ?? "TANPA ERROR");

    // Gambar event: hanya admin yang boleh mengunggah, dan hanya JPEG.
    for (const [who, client] of [["parent", parent], ["coach", coach]]) {
      const up = await client.storage.from("event-images").upload(imagePath, jpeg, { contentType: "image/jpeg" });
      check(`${who} tidak bisa mengunggah gambar event`, Boolean(up.error), up.error?.message ?? "TANPA ERROR");
    }
    const notJpeg = await admin.storage.from("event-images").upload("00000000-0000-4000-8000-0000000000e2.png", new Blob(["x"], { type: "image/png" }), { contentType: "image/png" });
    check("bucket gambar event menolak selain JPEG", Boolean(notJpeg.error), notJpeg.error?.message ?? "TANPA ERROR");
    const up = await admin.storage.from("event-images").upload(imagePath, jpeg, { contentType: "image/jpeg" });
    const publicUrl = admin.storage.from("event-images").getPublicUrl(imagePath).data.publicUrl;
    const fetched = up.error ? null : await fetch(publicUrl);
    check("admin mengunggah gambar event, dan gambarnya bisa dibuka", !up.error && fetched?.status === 200, up.error?.message ?? String(fetched?.status));
    const parentRemove = await parent.storage.from("event-images").remove([imagePath]);
    const stillThere = (await fetch(`${publicUrl}?t=${Date.now()}`)).status === 200;
    check("parent tidak bisa menghapus gambar event", stillThere, `${parentRemove.data?.length ?? 0} file terhapus`);
  } finally {
    await admin.from("events").delete().like("title", "Uji Event%");
    await admin.storage.from("event-images").remove([imagePath, "00000000-0000-4000-8000-0000000000e2.png"]);
  }
}

// --- Pendaftaran murid baru -----------------------------------------------------
{
  const ZERO = "00000000-0000-0000-0000-000000000000";
  const err = (r) => r.error?.message ?? "TANPA ERROR";
  const newcomer = await as("demo-baru@bsplash.test");
  const parentId = (await parent.auth.getUser()).data.user.id;
  const newcomerId = (await newcomer.auth.getUser()).data.user.id;
  const BUCKET = "registration-files";
  const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" });
  const packages = (await admin.from("packages").select("id, code, price")).data;
  const packageId = (code) => packages.find((item) => item.code === code).id;
  const userIdOf = async (client) => (await client.auth.getUser()).data.user?.id ?? null;
  const upload = async (client, folder, ext = "jpg") => {
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    const body = ext === "jpg" ? jpeg : new Blob(["uji"], { type: ext === "pdf" ? "application/pdf" : "image/png" });
    const r = await client.storage.from(BUCKET).upload(path, body, { contentType: body.type });
    return { path, error: r.error };
  };
  // Foto dan bukti transfer diunggah sekali per akun, lalu dipakai ulang di
  // semua pengajuan uji supaya tidak menabrak batas 20 berkas per akun.
  const uploadedFiles = new Map();
  const filesFor = async (client) => {
    const uid = await userIdOf(client);
    if (!uid) return {};
    if (!uploadedFiles.has(uid)) {
      const photo = await upload(client, uid);
      const proof = await upload(client, uid, "pdf");
      if (photo.error || proof.error) throw new Error(`unggah berkas uji: ${(photo.error ?? proof.error).message}`);
      uploadedFiles.set(uid, { p_photo_path: photo.path, p_payment_proof_path: proof.path });
    }
    return uploadedFiles.get(uid);
  };
  const submit = async (client, childName, extra = {}) => client.rpc("submit_registration", {
    p_parent_name: "Orang Tua Uji", p_parent_phone: "0812-0000-0001", p_parent_address: "Jl. Uji Coba No. 1",
    p_child_name: childName, p_child_gender: "female", p_age_group: "B (SD kelas 1, 2)", p_occupation: "SD kelas 1",
    p_package_id: packageId("classic"), ...(await filesFor(client)), ...extra,
  });
  const regById = async (id) => (await admin.from("registrations").select("id, status, parent_phone, student_id, linked_existing, decision_note, preferred_day_of_week, preferred_start_time, package_id").eq("id", id).single()).data;
  const roleOf = async (id) => (await admin.from("profiles").select("role").eq("id", id).single()).data.role;
  const studentCount = () => count(admin, "students");
  const slotOf = async (coachName, day, time) =>
    (await admin.from("slots").select("id, coaches!inner(name)").eq("coaches.name", coachName).eq("day_of_week", day).eq("start_time", time).single()).data.id;

  try {
    // Sisa kursi untuk pendaftar
    const fullSlot = await slotOf("Coach Aisyah", 6, "08:00:00");
    const openSlot = await slotOf("Coach Zahra", 0, "08:00:00");
    const avail = await newcomer.rpc("slot_availability");
    const fullRow = avail.data?.find((s) => s.slot_id === fullSlot);
    check("akun tanpa peran bisa melihat slot dan sisa kursinya", !avail.error && avail.data.length === 30 && fullRow?.seats_left === 0, avail.error?.message ?? `${avail.data.length} slot, slot penuh sisa ${fullRow?.seats_left}`);
    check("anon tidak bisa melihat sisa kursi", Boolean((await anon.rpc("slot_availability")).error), err(await anon.rpc("slot_availability")));
    check("anon tidak bisa mendaftar", Boolean((await submit(anon, "Uji Daftar Anon")).error), err(await submit(anon, "Uji Daftar Anon")));

    // Paket dan pengaturan pendaftaran
    const publicPackages = await anon.from("packages").select("code, price").order("sort_order");
    check("tamu bisa melihat daftar paket dan harganya", !publicPackages.error && publicPackages.data.map((item) => item.code).join(",") === "classic,privat,prestasi", publicPackages.error?.message ?? publicPackages.data.map((item) => item.code).join(","));
    const publicFee = await anon.from("registration_settings").select("registration_fee").maybeSingle();
    check("tamu bisa melihat biaya pendaftaran", publicFee.data?.registration_fee === 150000, publicFee.error?.message ?? String(publicFee.data?.registration_fee));
    const publicBank = await anon.from("registration_settings").select("bank_account, whatsapp_group_url");
    check("tamu tidak bisa membaca rekening dan link grup", Boolean(publicBank.error), publicBank.error?.code ?? "TANPA ERROR");
    const memberBank = await newcomer.from("registration_settings").select("bank_account").maybeSingle();
    check("akun yang login bisa membaca rekening", !memberBank.error && typeof memberBank.data?.bank_account === "string", memberBank.error?.message ?? "ok");
    for (const [who, client] of [["parent", parent], ["coach", coach], ["akun tanpa peran", newcomer]]) {
      const price = await client.from("packages").update({ price: 1 }).eq("code", "classic").select("id");
      check(`${who} tidak bisa mengubah harga paket`, (price.data?.length ?? 0) === 0, `${price.data?.length ?? price.error?.code} baris`);
      const fee = await client.from("registration_settings").update({ registration_fee: 1 }).eq("id", true).select("id");
      check(`${who} tidak bisa mengubah pengaturan pendaftaran`, (fee.data?.length ?? 0) === 0, `${fee.data?.length ?? fee.error?.code} baris`);
    }
    const classicPrice = packages.find((item) => item.code === "classic").price;
    const raised = await admin.from("packages").update({ price: classicPrice + 1000 }).eq("code", "classic").select("price");
    check("admin bisa mengubah harga paket", raised.data?.[0]?.price === classicPrice + 1000, raised.error?.message ?? String(raised.data?.[0]?.price));
    await admin.from("packages").update({ price: classicPrice }).eq("code", "classic");
    const hiddenPackage = await admin.from("packages").update({ active: false }).eq("code", "prestasi").select("id");
    const visibleCodes = (await anon.from("packages").select("code")).data?.map((item) => item.code) ?? [];
    check("paket yang dinonaktifkan tidak tampil untuk pendaftar", !hiddenPackage.error && !visibleCodes.includes("prestasi"), visibleCodes.join(","));
    check("paket yang dinonaktifkan tidak bisa dipilih", err(await submit(newcomer, "Uji Daftar Paket", { p_package_id: packageId("prestasi") })) === "package_not_available", "ok");
    await admin.from("packages").update({ active: true }).eq("code", "prestasi");

    // Berkas pendaftaran: folder per akun, hanya pemilik dan admin yang bisa membuka
    const ownFiles = await filesFor(newcomer);
    const foreign = await upload(parent, newcomerId);
    check("akun lain tidak bisa mengunggah ke folder pendaftar", Boolean(foreign.error), foreign.error?.message ?? "TANPA ERROR");
    const wrongType = await upload(newcomer, newcomerId, "png");
    check("berkas pendaftaran hanya menerima JPEG dan PDF", Boolean(wrongType.error), wrongType.error?.message ?? "TANPA ERROR");
    for (const [who, client] of [["orang tua lain", parent], ["coach", coach], ["tamu", anon]]) {
      const peek = await client.storage.from(BUCKET).download(ownFiles.p_payment_proof_path);
      check(`${who} tidak bisa membuka bukti transfer pendaftar`, Boolean(peek.error), peek.error?.message ?? "TERBUKA");
    }
    const ownRead = await newcomer.storage.from(BUCKET).download(ownFiles.p_photo_path);
    check("pendaftar bisa membuka berkasnya sendiri", !ownRead.error, ownRead.error?.message ?? "ok");
    const adminLink = await admin.storage.from(BUCKET).createSignedUrl(ownFiles.p_payment_proof_path, 60);
    const viaLink = adminLink.error ? null : await fetch(adminLink.data.signedUrl);
    check("admin bisa membuka berkas pendaftar lewat tautan sementara", viaLink?.status === 200, adminLink.error?.message ?? String(viaLink?.status));
    const parentFiles = await filesFor(parent);
    check("berkas milik akun lain tidak bisa dipakai mendaftar", err(await submit(newcomer, "Uji Daftar Berkas", { p_photo_path: parentFiles.p_photo_path })) === "file_missing", "ok");
    check("berkas yang belum diunggah ditolak", err(await submit(newcomer, "Uji Daftar Berkas", { p_photo_path: `${newcomerId}/${crypto.randomUUID()}.jpg` })) === "file_missing", "ok");
    check("pendaftaran tanpa alamat ditolak", err(await submit(newcomer, "Uji Daftar Alamat", { p_parent_address: " " })) === "invalid_input", "ok");
    check("tanggal lahir di masa depan ditolak", err(await submit(newcomer, "Uji Daftar Lahir", { p_birth_date: "2999-01-01" })) === "invalid_input", "ok");

    // Siapa boleh mendaftar, dan isian yang ditolak
    check("coach tidak bisa mendaftarkan murid", err(await submit(coach, "Uji Daftar Coach")) === "role_conflict", err(await submit(coach, "Uji Daftar Coach")));
    check("admin tidak bisa mendaftarkan murid", err(await submit(admin, "Uji Daftar Admin")) === "role_conflict", err(await submit(admin, "Uji Daftar Admin")));
    check("nomor WA yang tidak valid ditolak", err(await submit(newcomer, "Uji Daftar Satu", { p_parent_phone: "123" })) === "invalid_input", "ok");
    check("nama anak kosong ditolak", err(await submit(newcomer, "  ")) === "invalid_input", "ok");
    // Pendaftar memilih hari dan jam saja. Coach ditentukan admin saat menyetujui.
    check("hari dan jam tanpa slot aktif ditolak", err(await submit(newcomer, "Uji Daftar Satu", { p_preferred_day: 3, p_preferred_time: "03:00" })) === "slot_not_available", "ok");
    check("hari tanpa jam ditolak", err(await submit(newcomer, "Uji Daftar Satu", { p_preferred_day: 6 })) === "invalid_input", "ok");
    const direct = await newcomer.from("registrations").insert({ profile_id: newcomerId, parent_name: "X", parent_phone: "62812", child_name: "Uji Daftar Langsung", child_gender: "male", status: "approved" });
    check("pendaftaran tidak bisa ditulis langsung ke tabel", Boolean(direct.error), direct.error?.code ?? "TANPA ERROR");

    // Diajukan, lalu siapa yang bisa melihatnya
    const first = await submit(newcomer, "Uji Daftar Satu", { p_preferred_day: 0, p_preferred_time: "08:00", p_note: "  usia 6 tahun  " });
    const firstRow = first.error ? null : await regById(first.data);
    check("pendaftaran tersimpan dan nomor WA dirapikan", !first.error && firstRow.status === "pending" && firstRow.parent_phone === "6281200000001", first.error?.message ?? `${firstRow.status} / ${firstRow.parent_phone}`);
    check("anak yang sama tidak bisa didaftarkan dua kali", err(await submit(newcomer, "uji daftar SATU")) === "duplicate_registration", err(await submit(newcomer, "uji daftar SATU")));
    check("pendaftar melihat pendaftarannya sendiri", (await count(newcomer, "registrations")) === 1, String(await count(newcomer, "registrations")));
    check("orang tua lain tidak melihat pendaftaran itu", (await count(parent, "registrations")) === 0, String(await count(parent, "registrations")));
    check("coach tidak melihat pendaftaran", (await count(coach, "registrations")) === 0, String(await count(coach, "registrations")));
    const tamper = await newcomer.from("registrations").update({ status: "approved" }).eq("id", first.data).select("id");
    check("pendaftar tidak bisa menyetujui lewat tabel", Boolean(tamper.error) || tamper.data.length === 0, tamper.error?.code ?? `${tamper.data.length} baris`);

    // Keputusan hanya oleh admin
    for (const [who, client] of [["pendaftar", newcomer], ["parent", parent], ["coach", coach]]) {
      check(`${who} tidak bisa menyetujui pendaftaran`, err(await client.rpc("approve_registration", { p_registration_id: first.data })) === "not_allowed", "ok");
      check(`${who} tidak bisa menolak pendaftaran`, err(await client.rpc("reject_registration", { p_registration_id: first.data })) === "not_allowed", "ok");
    }
    const zaki = (await admin.from("students").select("id").eq("name", "Zaki").single()).data.id;
    check("pendaftar tidak bisa menghubungkan diri ke murid", err(await newcomer.rpc("link_registration", { p_registration_id: first.data, p_student_id: zaki })) === "not_allowed", "ok");

    // Dibatalkan pendaftar
    check("orang lain tidak bisa membatalkan pendaftaran itu", err(await parent.rpc("withdraw_registration", { p_registration_id: first.data })) === "registration_not_pending", "ok");
    const withdrawn = await newcomer.rpc("withdraw_registration", { p_registration_id: first.data });
    check("pendaftar bisa membatalkan pendaftarannya", !withdrawn.error && (await regById(first.data)).status === "withdrawn", err(withdrawn));
    check("pendaftaran yang sudah dibatalkan tidak bisa disetujui", err(await admin.rpc("approve_registration", { p_registration_id: first.data })) === "registration_not_pending", "ok");

    // Ditolak admin: akun pendaftar tetap tanpa peran
    const second = await submit(newcomer, "Uji Daftar Dua");
    const rejected = await admin.rpc("reject_registration", { p_registration_id: second.data, p_note: "Kelas sedang penuh" });
    const secondRow = await regById(second.data);
    check("ditolak: catatan tersimpan, akun tetap tanpa peran", !rejected.error && secondRow.status === "rejected" && secondRow.decision_note === "Kelas sedang penuh" && (await roleOf(newcomerId)) === null, err(rejected));

    // Paket yang jadwalnya diatur admin tidak menyimpan pilihan slot
    const privat = await submit(newcomer, "Uji Daftar Privat", { p_package_id: packageId("privat"), p_preferred_day: 0, p_preferred_time: "08:00", p_schedule_request: "Selasa sore" });
    const privatRow = privat.error ? null : await regById(privat.data);
    check("paket privat: pilihan hari dan jam diabaikan, paket tercatat", !privat.error && privatRow.preferred_day_of_week === null && privatRow.preferred_start_time === null && privatRow.package_id === packageId("privat"), err(privat));
    if (!privat.error) await newcomer.rpc("withdraw_registration", { p_registration_id: privat.data });

    // Batas pendaftaran yang menunggu per akun
    const batch = [];
    for (const n of [1, 2, 3, 4, 5]) batch.push(await submit(newcomer, `Uji Daftar Batas ${n}`));
    check("satu akun paling banyak punya 5 pendaftaran menunggu", batch.every((r) => !r.error) && err(await submit(newcomer, "Uji Daftar Batas 6")) === "too_many_pending", batch.map(err).join(","));

    // Disetujui sebagai murid baru (didaftarkan orang tua yang sudah punya anak)
    const before = await studentCount();
    const sibling = await submit(parent, "Uji Daftar Adik", { p_preferred_day: 6, p_preferred_time: "08:00" });
    const siblingPending = sibling.error ? null : await regById(sibling.data);
    check("pendaftaran menyimpan hari dan jam, bukan coach", siblingPending?.preferred_day_of_week === 6 && siblingPending?.preferred_start_time === "08:00:00", sibling.error?.message ?? `${siblingPending?.preferred_day_of_week} ${siblingPending?.preferred_start_time}`);
    const toFull = await admin.rpc("approve_registration", { p_registration_id: sibling.data, p_slot_id: fullSlot });
    check("disetujui ke slot penuh: ditolak dan tidak ada murid yang dibuat", err(toFull) === "slot_full" && (await studentCount()) === before && (await regById(sibling.data)).status === "pending", `${err(toFull)} / ${await studentCount()} murid`);
    const todayWib = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
    const [year, month] = todayWib.split("-").map(Number);
    const nextMonthStart = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    const yesterday = new Date(Date.parse(`${todayWib}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
    const pastStart = await admin.rpc("approve_registration", { p_registration_id: sibling.data, p_slot_id: openSlot, p_start_date: yesterday });
    check("tanggal mulai yang sudah lewat ditolak", err(pastStart) === "invalid_start_date" && (await studentCount()) === before, err(pastStart));
    const approved = await admin.rpc("approve_registration", { p_registration_id: sibling.data, p_slot_id: openSlot, p_start_date: nextMonthStart, p_mark_paid: true });
    const siblingRow = await regById(sibling.data);
    const newStudent = approved.error ? null : (await admin.from("students").select("id, name, gender, package_id, enrollments(slot_id, start_date), bookings(id, sessions(session_date)), payments(period, status, note)").eq("id", approved.data).single()).data;
    check("disetujui: murid baru dibuat dengan slot dan jadwalnya", !approved.error && newStudent.name === "Uji Daftar Adik" && newStudent.gender === "female" && newStudent.enrollments[0]?.slot_id === openSlot && newStudent.bookings.length > 0, approved.error?.message ?? `${newStudent.name}, ${newStudent.bookings.length} booking`);
    check("disetujui: les mulai awal bulan depan, tanpa sesi sebelum itu", newStudent?.enrollments[0]?.start_date === nextMonthStart && newStudent.bookings.every((b) => b.sessions.session_date >= nextMonthStart), `${newStudent?.enrollments[0]?.start_date}, sesi pertama ${newStudent?.bookings.map((b) => b.sessions.session_date).sort()[0]}`);
    check("disetujui: paket murid tercatat", newStudent?.package_id === packageId("classic"), String(newStudent?.package_id));
    // Coach bisa diganti sebelum les dimulai tanpa memajukan tanggal mulainya.
    const otherSlot = await slotOf("Coach Yusuf", 6, "09:00:00");
    const swapped = await admin.rpc("set_student_slot", { p_student_id: approved.data, p_slot_id: otherSlot });
    const afterSwap = (await admin.from("students").select("enrollments(slot_id, start_date, end_date), bookings(sessions(session_date, slot_id))").eq("id", approved.data).single()).data;
    const openEnrollment = afterSwap.enrollments.find((e) => e.end_date === null);
    check("ganti coach sebelum mulai: tanggal mulai tetap awal bulan depan", !swapped.error && afterSwap.enrollments.length === 1 && openEnrollment?.slot_id === otherSlot && openEnrollment.start_date === nextMonthStart && afterSwap.bookings.length > 0 && afterSwap.bookings.every((b) => b.sessions.slot_id === otherSlot && b.sessions.session_date >= nextMonthStart), swapped.error?.message ?? `${openEnrollment?.start_date}, ${afterSwap.bookings.length} booking`);
    check("disetujui: bulan pertama ditandai lunas", newStudent?.payments.length === 1 && newStudent.payments[0].period === nextMonthStart && newStudent.payments[0].status === "paid", JSON.stringify(newStudent?.payments));
    check("disetujui: pendaftaran menunjuk ke murid baru", siblingRow.status === "approved" && siblingRow.student_id === approved.data && siblingRow.linked_existing === false, siblingRow.status);
    check("disetujui: orang tua langsung melihat anak barunya", (await count(parent, "students")) === 3, String(await count(parent, "students")));
    check("keputusan pendaftaran tidak bisa diubah lagi", err(await admin.rpc("reject_registration", { p_registration_id: sibling.data })) === "registration_not_pending", "ok");

    // Dihubungkan ke murid yang sudah ada
    const existing = await submit(parent, "Zaki");
    const afterSubmit = await studentCount();
    check("menghubungkan ke murid yang tidak ada ditolak", err(await admin.rpc("link_registration", { p_registration_id: existing.data, p_student_id: ZERO })) === "student_not_found", "ok");
    const linked = await admin.rpc("link_registration", { p_registration_id: existing.data, p_student_id: zaki });
    const existingRow = await regById(existing.data);
    const parentSeesZaki = (await parent.from("students").select("id").eq("id", zaki)).data?.length === 1;
    check("dihubungkan: akun jadi wali murid lama, tanpa murid baru", !linked.error && existingRow.status === "approved" && existingRow.linked_existing === true && existingRow.student_id === zaki && parentSeesZaki && (await studentCount()) === afterSubmit, err(linked));
  } finally {
    // Kembalikan data demo seperti semula.
    await admin.from("registrations").delete().neq("id", ZERO);
    await admin.from("students").delete().like("name", "Uji Daftar%");
    await admin.from("packages").update({ active: true }).neq("id", ZERO);
    for (const client of [newcomer, parent, coach, admin]) {
      const uid = await userIdOf(client);
      const listed = await admin.storage.from("registration-files").list(uid);
      const names = (listed.data ?? []).map((file) => `${uid}/${file.name}`);
      if (names.length > 0) await admin.storage.from("registration-files").remove(names);
    }
    const zaki = (await admin.from("students").select("id").eq("name", "Zaki").single()).data.id;
    await admin.from("guardians").delete().eq("profile_id", parentId).eq("student_id", zaki);
    await parent.from("profiles").update({ phone: null }).eq("id", parentId);
  }
}

for (const r of results) console.log(`${r.pass ? "LULUS" : "GAGAL"}  ${r.name}  [${r.detail}]`);
console.log(`\n${results.filter((r) => r.pass).length}/${results.length} lulus`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
