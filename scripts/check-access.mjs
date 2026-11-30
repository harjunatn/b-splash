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

for (const r of results) console.log(`${r.pass ? "LULUS" : "GAGAL"}  ${r.name}  [${r.detail}]`);
console.log(`\n${results.filter((r) => r.pass).length}/${results.length} lulus`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
