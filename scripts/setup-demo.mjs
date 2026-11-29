// Menyiapkan akses demo untuk development:
//   1. membuat supabase/seeds/demo_access.sql dari template, dengan password
//      dan token undangan acak;
//   2. menulis DEMO_LOGIN_ENABLED dan DEMO_LOGIN_PASSWORD ke .env.local.
//
// Nilai rahasia tidak dicetak ke terminal. Pakai --force untuk membuat ulang.

import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const templatePath = resolve(root, "supabase/seeds/demo_access.sql.example");
const outputPath = resolve(root, "supabase/seeds/demo_access.sql");
const envPath = resolve(root, ".env.local");
const force = process.argv.includes("--force");

if (existsSync(outputPath) && !force) {
  console.log(
    "supabase/seeds/demo_access.sql sudah ada. Tambahkan --force untuk membuat ulang.",
  );
  process.exit(0);
}

const hex = (bytes) => randomBytes(bytes).toString("hex");
const password = hex(12);

const sql = readFileSync(templatePath, "utf8")
  .replaceAll("__DEMO_PASSWORD__", password)
  .replaceAll("__INVITE_ADMIN__", hex(16))
  .replaceAll("__INVITE_COACH__", hex(16))
  .replaceAll("__INVITE_PARENT__", hex(16))
  .replace(
    /^-- File ini adalah TEMPLATE\.[\s\S]*?database\.\n/m,
    "-- Dibuat oleh `npm run demo:setup`. Jangan di-commit.\n",
  );
writeFileSync(outputPath, sql, { mode: 0o600 });

const envLines = existsSync(envPath)
  ? readFileSync(envPath, "utf8").split("\n")
  : [];
const setEnv = (key, value) => {
  const line = `${key}=${value}`;
  const index = envLines.findIndex((l) => l.startsWith(`${key}=`));
  if (index === -1) envLines.push(line);
  else envLines[index] = line;
};
setEnv("DEMO_LOGIN_ENABLED", "true");
setEnv("DEMO_LOGIN_PASSWORD", password);
writeFileSync(
  envPath,
  envLines.join("\n").replace(/\n*$/, "\n"),
  { mode: 0o600 },
);

console.log("Dibuat: supabase/seeds/demo_access.sql");
console.log("Diperbarui: .env.local (DEMO_LOGIN_ENABLED, DEMO_LOGIN_PASSWORD)");
console.log("Lanjutkan dengan: npm run db:seed");
