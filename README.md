# B-Splash

Aplikasi les renang B-Splash: jadwal per coach, absensi QR, reschedule,
pendaftaran murid baru, dan info event.
Rencana lengkap, aturan bisnis, dan tahapan pengerjaan ada di [PLAN.md](PLAN.md).

**Status:** tahap 0 sampai 4 selesai: fondasi, jadwal, absensi QR, reschedule,
dan pembayaran. Admin mengelola coach, murid, slot, undangan, dan status
pembayaran. Sesi per tanggal dibuat otomatis. Coach mengabsen lewat scan QR
atau manual. Orang tua punya kartu QR, riwayat hadir, status pembayaran, dan
bisa mengajukan pindah jadwal. Di luar tahapan itu ada dua fitur tambahan:
pendaftaran murid baru lewat link `/daftar` (pengganti Google Form) dan info
event yang tampil sebagai banner. Yang tersisa adalah deploy dan login Google.

## Stack

Next.js 16 (App Router) + TypeScript, Tailwind CSS 4 + shadcn/ui, dan Supabase
(Postgres, Auth, Row Level Security). Development langsung memakai satu project
Supabase cloud, tanpa Docker.

## Menjalankan dari nol

1. Pasang dependensi: `npm install`.
2. Salin `.env.local.example` menjadi `.env.local`, lalu isi URL project dan
   publishable key dari dashboard Supabase.
3. Hubungkan folder ke project Supabase: `supabase login`, lalu
   `supabase link --project-ref <project-ref>`.
4. Terapkan skema: `npm run db:push`.
5. Buat akses demo, lalu isi data contoh: `npm run demo:setup`, lalu
   `npm run db:seed`.
6. Jalankan: `npm run dev`, lalu buka http://localhost:3000.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server development |
| `npm run build` | Build produksi |
| `npm run lint` | ESLint |
| `npm run typecheck` | Membuat tipe route, lalu `tsc` |
| `npm run db:push` | Menerapkan migration baru ke Supabase cloud |
| `npm run db:types` | Membuat ulang `src/lib/database.types.ts` dari skema |
| `npm run db:seed` | Mengisi data contoh dan akun demo |
| `npm run demo:setup` | Membuat password dan token demo yang acak |
| `npm run test:access` | Menguji 185 aturan akses, jadwal, absensi, reschedule, pembayaran, event, dan pendaftaran lewat API Supabase |

Setelah menulis migration baru di `supabase/migrations`, jalankan
`npm run db:push` lalu `npm run db:types`.

## Login demo

Selama login Google belum disiapkan, halaman login menampilkan empat akun demo:
Admin, Coach, Orang tua, dan Akun baru (belum punya peran, untuk mencoba
undangan dan pendaftaran murid baru).

- Aktif kalau `DEMO_LOGIN_ENABLED=true` di `.env.local`.
- Password-nya hanya dibaca di server dan tidak pernah dikirim ke browser.
- Password dan token undangan contoh ada di `supabase/seeds/demo_access.sql`.
  File itu dibuat oleh `npm run demo:setup` dan tidak di-commit.
- Link undangan contoh berbentuk `http://localhost:3000/invite/<token>`.
- Setelah "Akun baru" dipakai menerima undangan atau disetujui pendaftarannya,
  akun itu punya peran. `npm run db:seed` mengembalikannya ke keadaan tanpa
  peran.

## Menyalakan login Google

1. Di Google Cloud Console, buat OAuth client ID bertipe Web application.
   Isi Authorized redirect URI dengan
   `https://<project-ref>.supabase.co/auth/v1/callback`.
2. Di dashboard Supabase, buka Authentication > Providers > Google, aktifkan,
   lalu isi Client ID dan Client Secret.
3. Masih di Authentication, buka URL Configuration. Isi Site URL dengan
   `http://localhost:3000` dan tambahkan `http://localhost:3000/**` ke daftar
   Redirect URLs. Tambahkan juga alamat produksi saat sudah ada.

Halaman login mengecek status provider dan menyimpannya beberapa menit. Kalau
tombol Google belum muncul, tunggu sebentar atau restart `npm run dev`.

## Struktur

```
src/app/(parent)     Halaman orang tua: anak ("/"), kartu QR, jadwal, pindah jadwal
src/app/coach        Halaman coach: sesi, absensi per sesi, dan slot mingguan
src/app/admin        Halaman admin: ringkasan, sesi, reschedule, pendaftaran, absensi, slot, murid, coach, event
src/app/daftar       Link pendaftaran murid baru (bisa dibuka tanpa login)
src/app/menunggu     Akun yang belum terhubung: status pendaftaran dan cara minta undangan
src/app/login        Login Google dan login demo
src/app/invite       Menerima undangan
src/app/auth         Callback login Google dan keluar akun
src/lib/supabase     Klien Supabase untuk browser, server, dan proxy
src/lib/auth.ts      Akun yang sedang login dan pengecekan peran
src/lib/actions      Server Action (login, aksi admin, absensi, reschedule, pendaftaran, event)
src/lib/event-image.ts  Memperkecil dan mengunggah gambar event dari browser admin
src/lib/registration-files.ts  Mengunggah foto peserta dan bukti transfer dari browser pendaftar
src/lib/dates.ts     Tanggal dalam WIB
src/proxy.ts         Menyegarkan sesi dan mengalihkan yang belum login
src/app/manifest.ts  Manifest untuk memasang app ke layar utama HP
scripts/make-icons.mjs  Membuat ulang ikon aplikasi dari satu SVG
supabase/migrations  Skema, RLS, dan fungsi database
supabase/seed.sql    Data contoh
```

## Cara kerja jadwal

- **Slot** adalah pola mingguan (coach, hari, jam). **Sesi** adalah pertemuan
  nyata per tanggal, dan **booking** adalah satu anak di satu sesi.
- Fungsi database `private.sync_schedule()` membuat sesi dan booking sampai
  6 minggu ke depan. Fungsi ini berjalan tiap malam pukul 00.05 WIB lewat
  `pg_cron`, dan otomatis tiap kali slot, pendaftaran, atau status murid
  berubah.
- Tanggal 29 ke atas tidak dibuatkan sesi, supaya tiap slot tepat 4 pertemuan
  per bulan.
- Satu sesi berlangsung satu jam dan selalu mulai tepat di jam (09.00–10.00,
  10.00–11.00). Database menolak jam di tengah-tengah.
- "Hari ini" selalu dihitung dalam WIB, baik di database (`private.today()`)
  maupun di aplikasi (`src/lib/dates.ts`).

## Cara kerja reschedule

- Orang tua memilih sesi pengganti dari halaman Jadwal. Kursi di sesi tujuan
  langsung ditahan (booking berstatus `pending`) sampai admin memutuskan.
- Disetujui: booking asal menjadi `moved` dan kursi yang ditahan menjadi
  `booked`. Ditolak atau dibatalkan: kursi dilepas dan booking asal tetap.
- Syarat pengajuan: paling lambat sehari sebelum sesi asal, masih ada kursi,
  dan sesi tujuan paling jauh 14 hari setelah sesi asal. Coach bebas dipilih.
- Admin bisa membatalkan sesi. Anak yang terjadwal mendapat hak ganti jadwal
  lewat alur yang sama, tanpa batas sehari sebelumnya.
- Isi `NEXT_PUBLIC_ADMIN_WHATSAPP` supaya tombol "Kabari admin" langsung
  mengarah ke nomor admin.

## Cara kerja pendaftaran murid baru

- Link `/daftar` dibagikan B-Splash sebagai pengganti Google Form. Rincian
  biaya dan paket terlihat tanpa login. Rekening dan form muncul setelah masuk.
- Isian form mengikuti form asli B-Splash, termasuk foto peserta dan bukti
  transfer. Kedua berkas diunggah dari browser ke bucket privat
  `registration-files`, ke folder milik akun pendaftar. Gambar diperkecil
  dulu, dan bukti transfer boleh berupa PDF.
- **Isi rekening tujuan transfer dari menu Pendaftaran.** Rekening tidak
  ditanam di kode. Data contoh hanya berisi rekening rekaan. Di tempat yang
  sama admin mengubah biaya pendaftaran, harga dan keterangan paket, catatan,
  dan link grup WhatsApp.
- Pendaftaran disimpan di tabel `registrations` dengan status menunggu. Data
  murid baru dibuat saat admin menyetujui di menu Pendaftaran.
- Pendaftar memilih hari dan jam saja. Sisa kursi yang tampil adalah jumlah
  dari semua coach di jam itu. **Coach ditentukan admin** saat menyetujui:
  slot di jam pilihan pendaftar ditawarkan lebih dulu, dan coach yang kursinya
  paling longgar terpilih otomatis. Coach bisa diganti nanti dari menu Murid.
- Admin punya tiga pilihan: setujui, hubungkan ke murid yang sudah ada, atau
  tolak. Saat menyetujui, admin memilih slot, mulai les (awal bulan depan atau
  sekarang), dan boleh langsung menandai lunas bulan mulainya. Semuanya lewat
  fungsi database (`approve_registration`, `link_registration`,
  `reject_registration`).
- Paket Classic memilih hari dan jam. Paket Privat dan Prestasi hanya dicatat
  sebagai pilihan paket; jadwalnya masih diatur admin di luar aplikasi.
- Pilihan "Kelompok umur" (A sampai G, sama dengan form asli) ada di
  `src/lib/registrations.ts`.
- Pendaftaran yang nama anaknya mirip dengan murid yang ada, atau nomor WA-nya
  pernah dipakai, diberi tanda supaya anak tidak terdaftar dua kali. Tanda itu
  dihitung di halaman (`src/lib/registrations.ts`) dan hanya sebagai petunjuk.
- Murid yang sudah les tetap diundang dari menu Murid, bukan lewat pendaftaran.

## Cara kerja info event

- Admin mengelola event di menu Event. Banner tampil di halaman awal orang tua
  dan coach sampai tanggal "tampil sampai" lewat, dihitung dalam WIB.
- Gambar disimpan di Supabase Storage, bucket `event-images`. Bucket itu
  publik untuk dibaca, tetapi hanya admin yang bisa mengunggah dan menghapus.
- Sebelum diunggah, gambar diperkecil di browser admin (sisi terpanjang 1600
  piksel, JPEG). Server Action hanya menerima nama filenya.
- `next.config.ts` mengizinkan `next/image` memuat gambar dari bucket itu saja.
  Alamatnya diambil dari `NEXT_PUBLIC_SUPABASE_URL` saat build.

## Cara kerja absensi

- Tiap murid punya token acak. Kartu QR-nya berisi `bsplash:<token>` dan
  dibuat di server (`src/app/(parent)/anak/[id]`).
- Coach membuka sesi hari ini, lalu scan. Pembacaan memakai `BarcodeDetector`
  bawaan browser, atau jsQR kalau browser belum punya (`src/lib/qr-detect.ts`).
- Semua aturan absensi ada di fungsi database `check_in`, `check_in_manual`,
  dan `undo_check_in`. Halaman hanya menampilkan hasilnya.
- **Kamera di HP butuh HTTPS.** Di `localhost` kamera laptop bisa dipakai,
  tapi alamat seperti `http://192.168.x.x:3000` tidak. Untuk mencoba di HP,
  deploy dulu atau pakai tunnel HTTPS.

## Catatan Next.js 16

Versi ini berbeda dari Next.js yang lebih lama. Dokumennya ikut terpasang di
`node_modules/next/dist/docs/`.

- **Cache Components aktif.** Komponen yang membaca sesi harus berada di dalam
  `<Suspense>`. Kerangka halaman dibuat statis, dan hanya bagian yang butuh
  data akun yang menunggu.
- **Klien Supabase di server memanggil `connection()`** supaya selalu dirender
  saat request. Tanpa itu, pembacaan jam di dalam klien auth memicu error
  prerender.
- **Middleware sekarang bernama Proxy** dan berada di `src/proxy.ts`.
- **Keluar akun memuat ulang halaman penuh.** Next.js menyimpan sampai tiga
  halaman terakhir secara tersembunyi supaya navigasi terasa cepat. Kalau
  keluar hanya berpindah halaman lewat router, isi halaman akun sebelumnya
  masih tertinggal di tab itu untuk akun berikutnya. Karena itu tombol Keluar
  adalah form HTML biasa ke `/auth/signout` (`SignOutForm`), bukan Server
  Action. Jangan menggantinya dengan `redirect()` atau `router.push()`.
- **Kalau halaman atau tombol tiba-tiba gagal saat development** dengan pesan
  seperti "is not a function" atau "Terjadi kesalahan", restart
  `npm run dev`. Ini terjadi dua kali, dua-duanya setelah `npm run build`
  dijalankan saat `npm run dev` masih jalan. Build produksi tidak terpengaruh.
- **File berakhiran ` 2` di folder `.next`** (misalnya `routes.d 2.ts`) adalah
  salinan ganda yang membuat `npm run typecheck` gagal. Hapus folder `.next`
  kalau itu muncul. Kemungkinan penyebabnya iCloud: folder Documents di Mac
  ini disinkronkan iCloud Drive, dan iCloud memberi nama seperti itu ke salinan
  file yang bentrok. Memindahkan project ke luar Documents akan menghentikannya.

## Deploy ke Vercel

- Isi environment variables di Vercel dengan nilai dari `.env.local`.
  `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` wajib;
  tanpa keduanya build gagal.
- `vercel.json` sudah mengarahkan server ke Tokyo (`hnd1`), dekat dengan
  database Supabase.
- Jangan pakai integrasi Supabase yang ditawarkan Vercel saat import. Project
  Supabase-nya sudah ada.
- Setelah login Google diaktifkan, tambahkan alamat Vercel ke Redirect URLs di
  Supabase.

## Sebelum dipakai dengan data nyata

- Set `DEMO_LOGIN_ENABLED=false` dan hapus akun demo serta undangan contoh.
- Matikan provider Email di Supabase kalau login hanya lewat Google. Login
  demo memakai provider itu, jadi sekarang masih menyala.
- Jangan jalankan `npm run db:seed` atau `npm run test:access`.
- Hapus event contoh dari menu Event.
- Isi rekening asli, cek harga paket, dan isi link grup WhatsApp di menu
  Pendaftaran.
- Tentukan berapa lama foto peserta dan bukti transfer disimpan. Sekarang
  berkas hanya terhapus kalau pendaftar membatalkan pendaftarannya.
- Berhenti development langsung ke database itu. Pakai Supabase lokal atau
  project kedua.
- Pindahkan project Supabase ke organisasi milik B-Splash.
