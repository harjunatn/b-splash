# B-Splash — Plan Aplikasi Les Renang

Disusun 29 November 2026. Status: tahap 0 (fondasi), tahap 1 (jadwal), tahap 2 (absensi QR), tahap 3 (reschedule), dan tahap 4 (pembayaran dan perapian) selesai, ditambah dua fitur tambahan: info event dan pendaftaran murid baru. Yang tersisa adalah deploy dan presentasi ke B-Splash. Cara menjalankan ada di [README.md](README.md).

## 1. Tujuan

Menggantikan pencatatan manual lewat WA admin dengan satu web app untuk:

- melihat jadwal les per coach,
- absensi dengan scan QR,
- reschedule ke sesi lain yang masih ada kursi,
- mencatat status pembayaran bulanan.

Aplikasi ini dibuat oleh orang tua murid untuk **ditawarkan** ke pengelola B-Splash. Karena itu versi pertama adalah demo dengan data contoh, dan semua aturan di bawah adalah asumsi yang masih perlu divalidasi B-Splash (lihat bagian 12).

## 2. Peran pengguna

| Peran | Yang bisa dilakukan |
|---|---|
| **Admin** (staf B-Splash) | Kelola coach, murid, slot, dan jadwal. Menyetujui reschedule. Membatalkan sesi. Menandai pembayaran. Melihat rekap absensi. Meninjau pendaftaran murid baru. Memasang info event. |
| **Coach** | Melihat sesi dan daftar muridnya. Scan QR untuk absensi. Absen manual. Melihat info event. |
| **Orang tua** | Melihat jadwal anak. Menampilkan QR anak. Mengajukan reschedule. Melihat riwayat hadir dan status bayar. Melihat info event. Mendaftarkan anak sebagai murid baru. |

Satu akun orang tua bisa punya beberapa anak, dan satu anak bisa punya lebih dari satu wali (misalnya ayah dan ibu).

## 3. Aturan bisnis

### Sudah diputuskan

- Satu coach menangani maksimal **5 anak** per sesi.
- Paket bulanan **4 pertemuan**, seminggu sekali di slot tetap, dibayar per bulan. Ini **Paket Classic**. B-Splash juga punya **Paket Privat** (1 peserta 1 pelatih, waktu bebas) dan **Paket Prestasi** (3x seminggu: Rabu, Kamis, Sabtu 16.30–18.00). Dari form pendaftaran asli, 30 November 2026.
- Ada **biaya pendaftaran awal**, dan les **dimulai tiap awal bulan**.
- Reschedule paling lambat **H-1**: diajukan sebelum pukul 00.00 pada hari sesi asal.
- Tidak ada kuota reschedule.
- Reschedule perlu **approval admin**.
- **Tidak ada aturan gender coach.** (Dikoreksi 30 November 2026; sebelumnya gender coach harus sama dengan gender murid.)
- **Saat mendaftar, coach ditentukan admin** sesuai jadwal yang masih tersedia, dan bisa diganti nanti sesuai kebutuhan. Pendaftar hanya memilih hari dan jam. Saat pindah jadwal, orang tua tetap memilih sesi pengganti yang sudah termasuk coach-nya.
- Satu sesi berlangsung **satu jam** dan selalu mulai tepat di jam: 09.00–10.00, 10.00–11.00. Tidak ada sesi yang mulai di tengah jam.
- Tidak ada level. Coach menyesuaikan dengan kemampuan tiap anak.

### Default yang dipakai, belum divalidasi

- **Bulan dengan 5 minggu:** minggu kelima libur, tetap 4 pertemuan per bulan.
- **Tidak datang tanpa reschedule:** pertemuan hangus.
- **Batas sesi pengganti:** mulai besok sampai 14 hari setelah sesi asal, boleh melewati pergantian bulan.
- **Belum lunas:** hanya tampil sebagai status, tidak memblokir absensi atau reschedule.
- **Zona waktu:** Asia/Jakarta (WIB).
- **Satu slot tetap per murid:** tiap anak hanya punya satu jadwal mingguan. Paket dua kali seminggu belum didukung.

## 4. Alur utama

### 4.1 Pendaftaran dan login

1. Admin memasukkan data anak (nama, gender) dan nomor WA orang tua.
2. App membuat link undangan. Admin menekan "Kirim via WA", yang membuka WA dengan pesan sudah terisi.
3. Orang tua membuka link, masuk dengan akun Google, dan akunnya langsung terhubung ke anaknya.

Coach diundang dengan cara yang sama. Admin pertama didaftarkan manual lewat seed.

Jalur undangan di atas dipakai untuk murid yang **sudah les** di B-Splash. Murid **baru** mendaftar sendiri, menggantikan Google Form:

1. B-Splash membagikan link pendaftaran (`/daftar`). Rincian biaya dan paket terlihat tanpa login.
2. Orang tua masuk dengan akun Google, lalu melihat rekening tujuan dan sisa kursi tiap hari dan jam (dijumlah dari semua coach di jam itu).
3. Orang tua transfer sesuai paket (biaya pendaftaran awal + harga paket), lalu mengisi form yang isinya mengikuti form asli B-Splash: data peserta, data orang tua atau wali, paket dan jadwal, tujuan, pengalaman bermain air, kekhususan keadaan, foto peserta, dan bukti transfer.
4. Pendaftaran berstatus menunggu. Data murid belum dibuat. Kalau admin sudah mengisi link grup WhatsApp, tombol gabung grup muncul di sini.
5. Admin membuka bukti transfer dan fotonya, lalu memilih salah satu:
   - **Setujui:** admin menentukan coach dengan memilih slot di hari dan jam pilihan pendaftar. Coach yang kursinya paling longgar terpilih otomatis, dan admin bisa menggantinya. Data murid dibuat dan akun pendaftar jadi orang tua murid itu. Admin memilih mulai awal bulan depan (bawaan) atau mulai sekarang, dan bisa langsung menandai lunas untuk bulan mulainya.
   - **Hubungkan ke murid yang sudah ada:** dipakai kalau anaknya ternyata sudah les. Akun pendaftar jadi wali murid lama, tanpa membuat murid baru.
   - **Tolak**, dengan catatan.
6. Aplikasi menandai pendaftaran yang nama anaknya mirip dengan murid yang ada, atau nomor WA-nya pernah dipakai, supaya anak tidak terdaftar dua kali.

Orang tua yang sudah punya akun bisa mendaftarkan anak lain lewat form yang sama.

Paket Classic memilih hari dan jam, lalu admin menentukan coach-nya. Paket Privat dan Prestasi hanya dicatat sebagai pilihan paket beserta jadwal yang diinginkan, dan jadwalnya diatur admin. Penjadwalan otomatis untuk dua paket itu belum ada: aplikasi masih mengandaikan satu slot per murid dan sesi tepat satu jam, sedangkan Prestasi tiga kali seminggu dan mulai pukul 16.30.

Login Google dipilih karena gratis. OTP lewat SMS atau WA berbayar per pesan.

Untuk development dan presentasi ada juga login demo: empat akun contoh (admin, coach, orang tua, dan akun tanpa peran) yang bisa dipakai tanpa Google. Login demo dimatikan lewat env sebelum ada data nyata.

### 4.2 Absensi QR

1. Tiap anak punya satu QR tetap. Orang tua menampilkannya dari HP, atau mencetaknya sebagai kartu.
2. Coach membuka sesi hari ini, menekan "Scan", lalu mengarahkan kamera ke QR.
3. Layar menampilkan hasilnya:
   - hijau dengan nama anak kalau anak terdaftar di sesi itu,
   - merah kalau tidak terdaftar, beserta info sesi anak yang sebenarnya hari itu.
4. Kalau QR ketinggalan, coach mengetuk nama anak di daftar untuk absen manual. Absen manual ditandai berbeda di rekap.

QR hanya berisi token acak, bukan nama atau ID anak. Admin bisa membuat ulang token kalau kartu hilang.

### 4.3 Reschedule

1. Orang tua memilih pertemuan yang mau dipindah, paling lambat H-1.
2. App menampilkan sesi pengganti yang memenuhi semua syarat:
   - masih ada kursi kosong,
   - tanggalnya antara besok dan 14 hari setelah sesi asal.
3. Orang tua memilih satu sesi. Kursinya langsung **ditahan** dengan status menunggu.
4. Admin menyetujui atau menolak dengan satu tap.
   - Disetujui: kursi di sesi asal terbuka untuk anak lain.
   - Ditolak: kursi yang ditahan dilepas, anak tetap di sesi asal.
5. Orang tua bisa membatalkan pengajuan selama masih menunggu.

Pengajuan yang belum diputuskan sampai sesi tujuan dimulai otomatis kedaluwarsa.

### 4.4 Sesi dibatalkan B-Splash

Kalau coach sakit, cuaca buruk, atau libur, admin membatalkan sesi dengan alasan. Semua anak di sesi itu mendapat hak ganti jadwal lewat alur reschedule yang sama, tanpa batas H-1.

### 4.5 Pembayaran

Admin menandai lunas atau belum per anak per bulan. Tidak ada payment gateway. Bukti transfer tetap dikirim lewat WA seperti sekarang.

### 4.6 Notifikasi

Versi pertama tidak memakai WA API. Sebagai gantinya ada tombol yang membuka WA dengan pesan sudah terisi:

- "Kabari admin" setelah orang tua mengajukan reschedule atau pendaftaran,
- "Kabari orang tua" setelah admin memutuskan atau membatalkan sesi.

### 4.7 Info event

Admin memasang info seperti lomba renang: judul, tanggal, deskripsi, link, dan gambar. Info itu tampil sebagai banner di halaman awal orang tua dan coach, dan bisa dibuka untuk melihat isi lengkapnya. Banner hilang sendiri setelah tanggal "tampil sampai" lewat. Admin juga bisa menyembunyikannya lebih awal.

## 5. Tech stack

| Bagian | Pilihan |
|---|---|
| Framework | Next.js (App Router) + TypeScript |
| UI | Tailwind CSS + shadcn/ui |
| Database | Supabase Postgres |
| Auth | Supabase Auth dengan Google, lewat `@supabase/ssr` |
| Validasi | zod |
| QR | Generate di client. Scan dengan `BarcodeDetector`, plus library fallback untuk browser yang belum mendukung (termasuk Safari iOS) |
| Hosting | Vercel |
| Bentuk app | PWA, bisa ditambahkan ke home screen |

Development langsung memakai satu project Supabase cloud, tanpa Supabase lokal atau Docker. Skema tetap disimpan sebagai migration di `supabase/migrations` dan diterapkan dengan `supabase db push`. Data demo ada di `supabase/seed.sql`. Tipe TypeScript dibuat dari skema dengan `supabase gen types`.

Selama belum dipakai B-Splash, isi database boleh dihapus kapan saja. Sebelum mulai dipakai sungguhan, data uji coba dikosongkan. Setelah ada data nyata, development tidak boleh lagi langsung ke project itu, dan saat itu baru perlu lingkungan terpisah (Supabase lokal atau project kedua).

## 6. Model data

| Tabel | Kolom utama |
|---|---|
| `profiles` | `id` (auth user), `role` (admin / coach / parent), `name`, `phone` |
| `coaches` | `id`, `name`, `gender`, `profile_id` (boleh kosong sebelum coach login), `active` |
| `students` | `id`, `name`, `gender`, `qr_token`, `active` |
| `guardians` | `profile_id`, `student_id` |
| `invites` | `token`, `role`, `coach_id`, `recipient_name`, `expires_at`, `claimed_by` |
| `invite_students` | `invite_id`, `student_id`: anak yang terhubung saat undangan orang tua diterima |
| `slots` | `id`, `coach_id`, `day_of_week`, `start_time`, `duration_min`, `capacity` (default 5), `active` |
| `enrollments` | `student_id`, `slot_id`, `start_date`, `end_date` |
| `sessions` | `id`, `slot_id`, `coach_id`, `date`, `start_time`, `status` (scheduled / cancelled), `cancel_reason` |
| `bookings` | `id`, `session_id`, `student_id`, `kind` (regular / makeup), `status`, `checked_in_at`, `checked_in_by`, `check_in_method` (qr / manual) |
| `reschedule_requests` | `id`, `from_booking_id`, `to_booking_id`, `status` (pending / approved / rejected / expired / withdrawn), `decided_by`, `decided_at`, `note` |
| `payments` | `student_id`, `period` (bulan), `status` (paid / unpaid), `paid_at`, `marked_by`, `note` |
| `registrations` | `profile_id` (akun pendaftar), data orang tua (`parent_name`, `parent_phone`, `parent_address`), data peserta (`child_name`, `child_gender`, `birth_date`, `age_group`, `occupation`, `jersey_size`), `package_id`, `preferred_day_of_week`, `preferred_start_time`, `schedule_request`, `goal`, `water_experience`, `special_needs`, `note`, `payment_proof_path`, `photo_path`, `status` (pending / approved / rejected / withdrawn), `student_id` (murid hasil persetujuan), `linked_existing`, `decision_note` |
| `packages` | `code`, `name`, `price` (per bulan), `description`, `picks_slot` (peserta memilih slot, atau jadwal diatur admin), `active`. `students.package_id` mencatat paket tiap murid |
| `registration_settings` | Satu baris: `registration_fee`, `bank_account`, `notes`, `whatsapp_group_url`, `jersey_chart_url` |
| `events` | `title`, `body`, `starts_on`, `ends_on`, `show_until`, `link_url`, `link_label`, `image_path`, `image_width`, `image_height`, `published` |

Foto peserta dan bukti transfer disimpan di bucket privat `registration-files`, satu folder per akun pendaftar. Berkas itu hanya bisa dibuka pengunggahnya dan admin, dan admin membukanya lewat tautan sementara.

Gambar event disimpan di Supabase Storage (bucket `event-images`). Gambar diperkecil di browser admin sebelum diunggah, jadi foto besar dari HP tidak membebani halaman orang tua.

Status `bookings`:

| Status | Arti | Menempati kursi |
|---|---|---|
| `booked` | Terjadwal | Ya |
| `pending` | Kursi ditahan, menunggu approval | Ya |
| `attended` | Hadir | Ya |
| `missed` | Tidak hadir, hangus | Tidak |
| `moved` | Sudah dipindah ke sesi lain | Tidak |
| `cancelled` | Sesi dibatalkan B-Splash, ada hak ganti | Tidak |

`slots` adalah pola mingguan, sedangkan `sessions` adalah pertemuan nyata per tanggal. Sesi dibuat dari slot secara bergulir sekitar 6 minggu ke depan, supaya sesi pengganti di bulan berikutnya sudah bisa dipilih.

### Operasi di database

Operasi yang rawan bentrok dibuat sebagai Postgres function dan dipanggil lewat RPC. Tiap function mengunci baris sesi sebelum menghitung kursi, jadi dua orang tua tidak bisa mengambil kursi terakhir yang sama.

| Function | Tugas |
|---|---|
| `sync_schedule(from, until)` | Membuat sesi dari slot, membuat booking dari enrollment, dan menghapus booking mendatang yang pendaftarannya sudah tidak berlaku. Aman dijalankan berulang. Berjalan harian lewat `pg_cron` dan tiap kali slot, pendaftaran, atau status murid berubah. |
| `refresh_schedule()` | Khusus admin. Menjalankan `sync_schedule` dari tombol "Perbarui jadwal". |
| `set_student_slot(student, slot)` | Khusus admin. Memindahkan murid ke slot tetap lain (termasuk mengganti coach) dalam satu transaksi. Kalau slot tujuan penuh, slot lama tetap berlaku. Kalau murid belum mulai les, tanggal mulainya dipertahankan. |
| `reschedule_options(booking)` | Daftar sesi pengganti yang boleh dipilih beserta sisa kursinya. Orang tua tidak bisa membaca booking anak lain, jadi hitungannya dilakukan di sini. |
| `request_reschedule(booking, target_session)` | Memeriksa semua syarat, lalu menahan kursi. Baris sesi tujuan dikunci supaya kursi terakhir hanya didapat satu anak. |
| `decide_reschedule(request, approve, note)` | Khusus admin. Menyetujui (booking asal jadi `moved`, kursi yang ditahan jadi `booked`) atau menolak (kursi dilepas). |
| `withdraw_reschedule(request)` | Orang tua membatalkan pengajuan yang masih menunggu. |
| `check_in(qr_token, session)` | Absen lewat scan. Mengembalikan hasilnya (hadir, sudah tercatat, bukan di sesi ini, QR tidak dikenal) supaya layar scan bisa menampilkan warna yang sesuai. |
| `check_in_manual(booking)` | Absen manual oleh coach atau admin. |
| `undo_check_in(booking)` | Membatalkan absen yang salah. |
| `regenerate_qr_token(student)` | Khusus admin. Membuat QR baru, misalnya saat kartu hilang. |
| `attendance_recap(from, to)` | Jumlah hadir dan tidak hadir per murid dalam satu rentang tanggal. |
| `cancel_session(session, reason)` | Khusus admin. Membatalkan sesi, memberi hak ganti ke anak yang terjadwal, dan menolak pengajuan yang menuju sesi itu. |
| `claim_invite(token)` | Menghubungkan akun baru ke anak atau ke data coach. |
| `slot_availability()` | Slot aktif beserta sisa kursinya, untuk form pendaftaran. Pendaftar belum boleh membaca tabel pendaftaran slot. |
| `submit_registration(...)` | Mengajukan pendaftaran satu peserta. Menolak akun admin dan coach, paket yang tidak aktif, berkas yang bukan milik akun itu atau belum terunggah, nama peserta yang sama, dan pendaftaran keenam yang masih menunggu. |
| `withdraw_registration(registration)` | Pendaftar membatalkan pendaftaran yang masih menunggu. |
| `approve_registration(registration, slot, start_date, mark_paid)` | Khusus admin. Membuat murid beserta paketnya, menghubungkan akun pendaftar, mendaftarkan ke slot mulai tanggal yang dipilih, dan bisa menandai lunas bulan mulainya. Kalau slotnya penuh, semuanya batal. |
| `link_registration(registration, student)` | Khusus admin. Menghubungkan akun pendaftar ke murid yang sudah ada. |
| `reject_registration(registration, note)` | Khusus admin. |
| `close_past_sessions()` | Harian pukul 00.10 WIB. Mengedaluwarsakan pengajuan yang sesi tujuannya sudah lewat, lalu menandai `missed` untuk anak yang tidak diabsen. |

### Akses data (Row Level Security)

- **Orang tua:** hanya data anaknya sendiri. Untuk sesi lain hanya terlihat nama coach, waktu, dan sisa kursi, tanpa nama anak lain.
- **Coach:** semua sesi beserta daftar nama muridnya. Tidak melihat kontak orang tua atau pembayaran.
- **Admin:** semua data.
- **Pendaftaran:** pendaftar hanya melihat pendaftarannya sendiri, termasuk foto dan bukti transfernya. Coach tidak melihat pendaftaran sama sekali.
- **Paket dan biaya:** daftar paket, harga, dan biaya pendaftaran terbuka untuk siapa saja. Rekening dan link grup hanya untuk yang sudah login. Hanya admin yang bisa mengubahnya.
- **Event:** semua yang login melihat event yang sedang tampil. Hanya admin yang melihat event tersembunyi atau yang sudah lewat, dan hanya admin yang bisa mengunggah gambar.

Data murid (`students`) tetap minimal: nama, gender, dan paket. Data yang lebih lengkap, termasuk foto, alamat, dan kekhususan keadaan, hanya ada di pendaftaran dan hanya dibaca admin. Ini mengikuti form asli B-Splash, dan menggantikan keputusan awal "tanpa foto". Form pendaftaran meminta persetujuan penyimpanan data.

## 7. Halaman

| Peran | Route | Isi |
|---|---|---|
| Umum | `/login`, `/invite/[token]` | Login Google, klaim undangan |
| | `/daftar` | Link pendaftaran murid baru: rincian biaya, form, dan status pendaftaran |
| | `/menunggu` | Akun yang belum terhubung: status pendaftaran, tombol daftar, dan cara minta undangan |
| Orang tua | `/` | Daftar anak, sesi berikutnya, status bayar |
| | `/anak/[id]` | Kartu QR, riwayat hadir |
| | `/jadwal` | Pertemuan mendatang, tombol reschedule |
| | `/reschedule/[bookingId]` | Pilih sesi pengganti |
| | `/event/[id]` | Isi lengkap satu event |
| Coach | `/coach` | Sesi mendatang, sesi hari ini ditandai |
| | `/coach/sesi/[id]` | Daftar murid, scan, absen manual |
| | `/admin/jadwal/[id]` | Halaman yang sama untuk admin, termasuk koreksi sesi yang sudah lewat |
| | `/coach/jadwal` | Jadwal mingguan |
| | `/coach/event/[id]` | Isi lengkap satu event |
| Admin | `/admin` | Pengajuan menunggu, sesi hari ini, belum lunas |
| | `/admin/reschedule` | Setujui atau tolak |
| | `/admin/pendaftaran` | Link pendaftaran, pengaturan biaya, paket, dan rekening, lalu setujui, hubungkan, atau tolak pendaftaran |
| | `/admin/event` | Tambah, ubah, sembunyikan, dan hapus event |
| | `/admin/murid`, `/admin/coach` | Kelola data dan undangan |
| | `/admin/jadwal` | Sesi per tanggal, pembatalan sesi |
| | `/admin/slot` | Kelola slot mingguan |
| | `/admin/pembayaran` | Tandai lunas per bulan |
| | `/admin/absensi` | Rekap dan export CSV |

Tampilan orang tua dan coach dirancang untuk HP lebih dulu. Halaman admin juga nyaman dipakai di laptop.

## 8. Tema visual

Warna diambil dari logo B-Splash. Nilainya perkiraan dari foto, ganti kalau B-Splash punya panduan brand.

| Token | Warna | Pemakaian |
|---|---|---|
| `blue` | `#1F4FBF` | Warna utama: tombol, navigasi |
| `sky` | `#29B6E8` | Info, elemen sekunder, motif ombak |
| `pink` | `#E84C9C` | Aksen dan sorotan |
| `green` | `#1E9B4B` | Hadir, lunas, disetujui |
| `yellow` | `#F4D01F` | Menunggu approval |
| `red` | `#DC3B3F` | Tidak hadir, ditolak, belum lunas |
| `ink` | `#14224A` | Teks |
| `white` | `#FFFFFF` | Latar |

- Kuning hanya dipakai sebagai latar dengan teks gelap, karena kontrasnya rendah di atas putih.
- Font judul membulat seperti logonya (misalnya Fredoka), font isi yang mudah dibaca (misalnya Nunito Sans).
- Demo memakai nama "B-Splash" sebagai teks. File logo resmi diminta ke B-Splash saat presentasi.

## 9. Tahapan pengerjaan

| Tahap | Isi | Selesai kalau |
|---|---|---|
| **0. Fondasi** | Scaffold project, tema, project Supabase cloud, skema dan seed demo, login Google, peran, undangan | Tiga peran bisa login dan melihat halaman masing-masing |
| **1. Jadwal** | Admin mengelola coach, murid, slot, enrollment. Sesi dibuat otomatis. Orang tua dan coach melihat jadwal | Jadwal sebulan tampil benar untuk ketiga peran |
| **2. Absensi QR** | Kartu QR anak, scan oleh coach, absen manual, riwayat dan rekap | Scan dari HP mencatat hadir, dan muncul di riwayat orang tua |
| **3. Reschedule** | Pengajuan, penahanan kursi, approval admin, pembatalan sesi, tombol WA | Kursi terakhir tidak bisa diambil dua anak sekaligus, dan aturan H-1 ditegakkan |
| **4. Pembayaran dan perapian** | Status lunas, dashboard admin, export CSV, PWA, deploy demo | Demo online siap dipresentasikan ke B-Splash |

Setelah tahap 4: presentasi ke B-Splash, validasi aturan, lalu revisi.

### Hasil tahap 0 (selesai 29 November 2026)

- Project Next.js 16 dengan tema B-Splash dan shadcn/ui.
- Semua tabel di bagian 6 sudah ada di Supabase, lengkap dengan RLS per peran. Fungsi database yang sudah ada baru `invite_preview` dan `claim_invite`; sisanya dibuat di tahapnya masing-masing.
- Aturan kapasitas slot sudah ditegakkan database saat anak didaftarkan ke slot tetap.
- Login demo, alur undangan, dan halaman awal tiga peran sudah berjalan.
- Login Google sudah ada kodenya, tapi belum bisa dicoba sampai provider Google diaktifkan di dashboard Supabase.
- `npm run test:access` menguji 27 aturan akses lewat API Supabase.

### Hasil tahap 1 (selesai 30 November 2026)

- Sesi dan booking dibuat otomatis dari slot mingguan sampai 6 minggu ke depan, diperbarui tiap malam dan tiap kali slot, pendaftaran, atau status murid berubah.
- Minggu kelima libur: tanggal 29 ke atas tidak dibuatkan sesi.
- Admin bisa menambah coach, murid, dan slot, mengatur slot tetap murid, menonaktifkan data, dan membuat link undangan yang bisa dikirim lewat WA.
- Admin, coach, dan orang tua masing-masing punya halaman jadwal per tanggal.
- `npm run test:access` sekarang menguji 44 aturan, termasuk pemindahan slot dan kegagalannya.

Yang sengaja belum ada di tahap 1:

- Mengubah jam atau kapasitas slot yang sudah ada. Untuk sekarang: buat slot baru, pindahkan muridnya, lalu nonaktifkan slot lama.
- Sesi yang sudah terbentuk tidak ikut hilang saat slot atau coach dinonaktifkan. Pembatalan sesi baru dibuat di tahap 3.
- Orang tua belum bisa melihat sisa kursi sesi lain. Itu dibutuhkan untuk reschedule di tahap 3.

### Hasil tahap 2 (selesai 30 November 2026)

- Orang tua punya halaman kartu QR per anak (bisa dicetak) beserta riwayat kehadirannya.
- Coach membuka sesi, lalu scan QR lewat kamera atau mengetuk "Tandai hadir". Absen yang salah bisa dibatalkan.
- Kamera tetap menyala setelah satu anak terbaca, supaya antrean bisa di-scan berturut-turut.
- Coach dan admin boleh mengabsen di sesi mana pun pada hari sesi itu, supaya coach pengganti tidak terhalang. Hanya admin yang boleh mengoreksi sesi yang sudah lewat.
- Tiap malam pukul 00.10 WIB, anak yang tidak diabsen di sesi yang sudah lewat ditandai tidak hadir.
- Admin punya rekap absensi per bulan dan bisa membuat QR baru untuk murid.
- `npm run test:access` sekarang menguji 64 aturan.

Yang belum teruji di tahap 2:

- Scan dengan kamera HP sungguhan. Alurnya sudah diuji di browser laptop dengan kamera tiruan, tapi kamera HP butuh alamat HTTPS, jadi baru bisa dicoba setelah aplikasi di-deploy.
- Pembaca QR cadangan (jsQR) untuk browser tanpa pembaca bawaan, misalnya Safari di iPhone, baru diuji di luar browser.

### Hasil tahap 3 (selesai 30 November 2026)

- Orang tua bisa mengajukan pindah jadwal dari halaman Jadwal. Yang tampil adalah sesi yang masih punya kursi, dari besok sampai 14 hari setelah sesi asal.
- Kursi di sesi tujuan langsung ditahan. Dua pengajuan untuk kursi terakhir diproses bergantian, jadi hanya satu yang mendapatkannya.
- Admin menyetujui atau menolak di halaman Reschedule, dengan catatan opsional. Orang tua bisa membatalkan pengajuan selama masih menunggu.
- Admin bisa membatalkan sesi dengan alasan. Anak yang terjadwal mendapat hak ganti jadwal tanpa batas H-1, satu kali, sampai 14 hari setelah sesi itu.
- Tombol WhatsApp: orang tua mengabari admin setelah mengajukan, dan admin mengabari orang tua setelah memutuskan atau membatalkan sesi.
- Pengajuan yang belum diputuskan sampai sesi tujuannya lewat kedaluwarsa otomatis pada malam berikutnya.
- Murid tetap baru ditolak masuk ke slot yang punya sesi penuh karena anak pengganti, supaya tidak ada sesi berisi 6 anak.
- `npm run test:access` sekarang menguji 92 aturan.

Batasan yang perlu diketahui:

- Sesi yang sudah dibatalkan tidak bisa diaktifkan lagi dari aplikasi.
- Anak tidak bisa pindah kembali ke sesi yang pernah ditinggalkannya.
- Nomor WhatsApp orang tua belum disimpan, jadi tombol "Kabari orang tua" membuka WhatsApp tanpa penerima dan admin memilih kontaknya sendiri.
- Tombol WhatsApp belum dicoba sampai benar-benar terkirim.

### Hasil tahap 4 (selesai 30 November 2026)

- Admin menandai lunas atau belum per murid per bulan di halaman Pembayaran, dengan saringan dan pilihan bulan. Orang tua melihat status bulan berjalan di kartu tiap anak.
- Belum lunas hanya tampil sebagai status dan tidak memblokir apa pun.
- Rekap absensi dan status pembayaran bisa diunduh sebagai CSV per bulan.
- Ringkasan admin menampilkan jumlah sesi hari ini, murid yang belum lunas bulan ini, dan pengajuan pindah jadwal yang menunggu.
- Aplikasi punya manifest dan ikon, jadi bisa dipasang ke layar utama HP. Ikonnya motif ombak berwarna B-Splash, bukan logo resmi.
- `vercel.json` mengarahkan server aplikasi ke Tokyo, dekat dengan database.
- `npm run test:access` sekarang menguji 99 aturan.

### Koreksi aturan (30 November 2026)

Dua aturan dikoreksi setelah tahap 4 selesai:

- **Aturan gender coach dihapus.** Coach bebas dipilih, baik untuk slot tetap maupun saat pindah jadwal. Gender coach dan murid tetap disimpan dan ditampilkan sebagai informasi.
- **Satu sesi satu jam, mulai tepat di jam.** Database menolak slot atau sesi yang mulai di tengah jam atau berdurasi selain 60 menit. Form slot memilih jam dari daftar, dan semua jam tampil sebagai rentang seperti 09.00–10.00. Slot contoh pukul 09.30 digeser ke 09.00.
- `npm run test:access` sekarang menguji 101 aturan.

### Hasil fitur tambahan (30 November 2026)

Dua fitur dari bagian 13 dikerjakan setelah koreksi aturan:

- **Info event.** Admin mengelola event di `/admin/event`. Banner tampil di halaman awal orang tua dan coach. Kalau event lebih dari satu, banner ditata sebaris dan digeser ke samping supaya daftar anak atau sesi tidak terdorong ke bawah.
- **Pendaftaran murid baru.** Link `/daftar` bisa dibuka tanpa login. Admin meninjau di `/admin/pendaftaran`, dan ringkasan admin menampilkan jumlah pendaftaran yang menunggu.
- Data contoh sekarang berisi satu event. `npm run db:seed` juga mengembalikan akun demo "Akun Baru" ke keadaan tanpa peran, supaya alur pendaftaran bisa didemokan berulang.
- `npm run test:access` sekarang menguji 153 aturan.
- **Keluar akun sekarang memuat ulang halaman penuh.** Sebelumnya, kalau admin keluar lalu orang lain masuk di tab yang sama, isi halaman terakhir admin masih tersimpan tersembunyi di tab itu. Ini penting untuk perangkat yang dipakai bergantian.

### Pendaftaran mengikuti form asli (30 November 2026)

Setelah melihat poster alur dan Google Form pendaftaran B-Splash (kelas reguler, usia di atas 5 tahun), pendaftaran disesuaikan:

- **Tiga paket** (Classic, Privat, Prestasi) dengan harga dari form asli, ditambah biaya pendaftaran awal. Harga, keterangan paket, rekening, catatan, dan link grup WhatsApp diubah admin dari menu Pendaftaran.
- **Isian form** mengikuti form asli, termasuk foto peserta dan bukti transfer. Gambar diperkecil di browser sebelum diunggah, dan bukti transfer boleh berupa PDF.
- **Persetujuan admin** menentukan mulai les (awal bulan depan atau sekarang) dan bisa menandai lunas bulan mulainya.
- **Murid yang belum mulai** tidak ditagih untuk bulan sebelum mulainya, di halaman orang tua, halaman pembayaran, unduhan CSV, dan ringkasan admin.
- **Rekening asli B-Splash tidak ditulis di kode atau data contoh.** Admin mengisinya sendiri, supaya aplikasi demo tidak meminta orang transfer ke rekening sungguhan.
- `npm run test:access` sekarang menguji 182 aturan.

Dua hal dijawab pemilik project di hari yang sama, lalu langsung disesuaikan:

- **Kelompok umur** memakai tujuh pilihan form asli: A (PG, TK), B (SD kelas 1, 2), C (SD kelas 3, 4), D (SD kelas 5, 6), E (SMP, SMA), F (Dewasa), G (Privat keluarga). Daftarnya ada di `src/lib/registrations.ts`.
- **Coach ditentukan admin.** Pendaftar memilih hari dan jam saja, dan sisa kursi yang tampil adalah jumlah dari semua coach di jam itu. Mengganti coach murid yang belum mulai les tidak memajukan tanggal mulainya.
- `npm run test:access` sekarang menguji 185 aturan.

Yang masih berupa tebakan atau belum ada:

- Paket Privat dan Prestasi belum dijadwalkan otomatis.
- Form untuk kelas usia 5 tahun ke bawah belum pernah dilihat.
- Teks di luar pendaftaran masih menyebut "anak" dan "orang tua", padahal peserta bisa dewasa.

Yang belum ada atau belum teruji:

- Pendaftaran lewat login Google belum dicoba, karena provider Google belum diaktifkan. Alurnya diuji dengan akun demo.
- Unggah gambar event diuji di browser laptop, belum dari HP.
- Deploy ke Vercel dikerjakan pemilik project dan belum selesai saat catatan ini ditulis.
- Pemasangan ke layar utama belum dicoba di HP sungguhan.
- Tidak ada mode offline. Aplikasi tetap butuh internet.

Pengujian difokuskan ke function database (kapasitas, H-1, batas 14 hari, sesi satu jam) terhadap project Supabase development, ditambah tes end-to-end untuk tiga alur utama: absensi, reschedule, dan approval.

## 10. Di luar cakupan versi pertama

- Payment gateway
- Notifikasi otomatis lewat WA API
- Laporan progres atau kemampuan anak
- Aplikasi native di Play Store atau App Store
- Mode offline
- Daftar tunggu saat sesi penuh
- Lebih dari satu cabang

## 11. Biaya dan risiko

**Biaya.** Selama development dan demo, free tier Supabase dan Vercel cukup. Untuk pemakaian nyata perlu paket berbayar:

- Supabase free mem-pause project setelah sekitar seminggu tanpa aktivitas dan tidak punya backup otomatis.
- Paket gratis Vercel hanya untuk pemakaian non-komersial.
- Project Supabase sebaiknya dipindah ke organisasi milik B-Splash.

Cek harga terbaru keduanya sebelum presentasi.

**Risiko yang perlu dites lebih awal.**

- **Sinyal di area kolam.** Scan butuh internet. Kalau sinyal lemah, coach memakai absen manual setelah tersambung.
- **Login Google dari link WA.** Google menolak login dari browser bawaan sebagian aplikasi. Perlu dites di Android dan iPhone, dan disiapkan petunjuk "buka di browser".
- **Kamera di browser.** Perlu dites di HP coach yang sebenarnya, terutama iPhone.
- **Beban admin.** Approval menambah pekerjaan admin, jadi harus bisa diselesaikan dengan satu tap.
- **Lokasi server.** Project Supabase berada di Tokyo. Saat deploy, pilih region server aplikasi yang dekat dengan Tokyo supaya tiap halaman tidak menunggu bolak-balik antarbenua.

## 12. Yang perlu divalidasi dengan B-Splash

1. Bulan dengan 5 minggu: libur, atau ada pertemuan kelima?
2. Tidak datang tanpa kabar: hangus, atau masih boleh diganti?
3. Sesi pengganti: berapa lama batasnya, dan boleh lewat bulan?
4. Belum bayar: sekadar status, atau anak tidak boleh ikut sesi?
5. Siapa yang scan: coach di kolam, atau staf di meja depan?
6. Daftar slot nyata: hari, jam, durasi, dan coach mana.
7. Siapa yang jadi admin, dan berapa cepat approval biasanya diberikan?
8. Apakah orang tua bebas memilih coach saat reschedule?
9. File logo dan panduan warna resmi.
10. Persetujuan orang tua untuk penyimpanan data anak.
11. Apakah ada murid yang les lebih dari sekali seminggu?
12. Kalau slot ditutup, sesi yang sudah terjadwal dibatalkan atau tetap jalan?
13. Kelompok umur "G (Privat keluarga)": apakah itu berarti satu pendaftaran untuk beberapa anggota keluarga?
14. Saat pindah jadwal, apakah orang tua boleh memilih coach, atau admin juga yang menentukan?
15. Info event: siapa saja yang perlu melihatnya, dan apakah coach perlu event khusus coach?
16. Paket Privat dan Prestasi: bagaimana jadwal dan kehadirannya dicatat sekarang?
17. Kelas usia 5 tahun ke bawah: form dan paketnya seperti apa?
18. Berapa lama foto dan bukti transfer perlu disimpan?

## 13. Catatan fitur tambahan

Dicatat 30 November 2026 dan dikerjakan di hari yang sama. Hasilnya ada di bagian 9, alurnya di bagian 4.1 dan 4.7.

Saat dicatat, beberapa pertanyaan belum dijawab. Jawaban di bawah adalah pilihan yang dipakai supaya fiturnya bisa dibuat. Semuanya masih perlu divalidasi B-Splash (bagian 12).

### Info event dan banner

| Pertanyaan | Yang dipakai |
|---|---|
| Siapa yang melihat banner? | Orang tua dan coach, di halaman awal masing-masing. |
| Isinya apa saja? | Judul wajib. Tanggal, deskripsi, link, dan gambar opsional. |
| Apakah banner hilang sendiri? | Ya, setelah tanggal "tampil sampai". Kalau dikosongkan, mengikuti tanggal event. Event tanpa tanggal tampil 30 hari. |

### Link registrasi murid baru

Arah yang disepakati sebelum dikerjakan:

- Jalur undangan dari admin tetap dipakai untuk murid yang sudah terdaftar di B-Splash. Registrasi mandiri hanya untuk murid baru.
- Registrasi mandiri tidak langsung membuat data murid. Pendaftaran disimpan di tabel tersendiri dengan status menunggu, lalu admin menyetujui atau menolak. Persetujuan admin tetap perlu karena kapasitas slot dan pembayaran.
- Pendaftar login dengan Google dulu, baru mengisi form. Setelah disetujui, akunnya langsung terhubung ke data anak tanpa link undangan.
- Halaman "akun belum terhubung" menampilkan status pendaftaran dan tombol ke form pendaftaran.
- Saat meninjau, admin bisa memilih "hubungkan ke murid yang sudah ada" supaya anak tidak terdaftar dua kali. Aplikasi menandai pendaftaran yang nama atau nomor WA-nya mirip dengan data yang ada.

| Pertanyaan | Yang dipakai |
|---|---|
| Data apa yang diisi pendaftar? | Terjawab oleh form asli B-Splash: lihat "Pendaftaran mengikuti form asli" di bagian 9. |
| Pendaftar memilih slot sendiri? | Pendaftar memilih hari dan jam yang masih punya kursi, sesuai poster alur B-Splash, atau memilih "minta dibantu admin". Coach ditentukan admin saat menyetujui. |
| Satu form untuk beberapa anak? | Satu pendaftaran untuk satu peserta. Orang tua mengisi form lagi untuk peserta berikutnya, paling banyak 5 pendaftaran yang menunggu per akun. |
