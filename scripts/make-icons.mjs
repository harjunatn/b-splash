// Membuat ikon aplikasi dari satu gambar SVG: ikon PWA di public/icons,
// serta ikon tab browser dan ikon iPhone di src/app.
//
// Ikon ini motif ombak dengan warna B-Splash, bukan logo resmi. Kalau logo
// resmi sudah ada, ganti SVG di bawah lalu jalankan: node scripts/make-icons.mjs

import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Tiga garis ombak di tengah, dalam area aman ikon "maskable" (80% tengah).
const waves = `
  <g fill="none" stroke-linecap="round" stroke-width="38">
    <path stroke="#ffffff" d="M124 186q33-46 66 0t66 0t66 0t66 0"/>
    <path stroke="#29b6e8" d="M124 256q33-46 66 0t66 0t66 0t66 0"/>
    <path stroke="#f4d01f" d="M124 326q33-46 66 0t66 0t66 0t66 0"/>
  </g>`;

const svg = (radius) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <rect width="512" height="512" rx="${radius}" fill="#1f4fbf"/>${waves}
    </svg>`,
  );

const outputs = [
  { file: "public/icons/icon-192.png", size: 192, radius: 112 },
  { file: "public/icons/icon-512.png", size: 512, radius: 112 },
  // Maskable dan iPhone: latar penuh, karena sudutnya dipotong oleh sistem.
  { file: "public/icons/icon-maskable-512.png", size: 512, radius: 0 },
  { file: "src/app/apple-icon.png", size: 180, radius: 0 },
  { file: "src/app/icon.png", size: 96, radius: 112 },
];

for (const { file, size, radius } of outputs) {
  const path = resolve(root, file);
  mkdirSync(dirname(path), { recursive: true });
  await sharp(svg(radius), { density: 300 }).resize(size, size).png().toFile(path);
  console.log("dibuat:", file);
}
