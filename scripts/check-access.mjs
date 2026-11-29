// Menguji aturan akses (RLS, hak kolom, aturan pendaftaran slot) lewat API
// publik Supabase, sebagai tamu, orang tua, coach, dan admin demo.
//
// Butuh data demo: npm run demo:setup && npm run db:seed.
// Angka yang dicek (32 murid, 30 slot, 3 undangan) mengikuti data demo itu.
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

for (const r of results) console.log(`${r.pass ? "LULUS" : "GAGAL"}  ${r.name}  [${r.detail}]`);
console.log(`\n${results.filter((r) => r.pass).length}/${results.length} lulus`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
