# Direktori Backend (`backend/`)

Direktori `backend/` menyimpan seluruh skema database **PostgreSQL (Supabase)**, kebijakan keamanan **Row Level Security (RLS)**, konfigurasi **Storage Buckets**, serta **Edge Functions** untuk sistem informasi **HIMAKALA**.

---

## Setup dan migrasi

Untuk database baru, jalankan [skema dasar](./database/FULL_SETUP_HIMAKALA.sql) di SQL Editor Supabase, lalu jalankan [migrasi 04](./database/04_supabase_auth_rls.sql). Untuk database lama, salin cadangan sesuai prosedur organisasi, uji migrasi di staging, dan jalankan migrasi 04 saja. Skrip 02 dan 03 sudah dihentikan.

Setelah migrasi 04, terapkan [migrasi katalog proker](../supabase/migrations/20261221051318_himakala_keep_published_program_visible.sql) sebelum merilis frontend. Katalog tetap menampilkan versi terakhir yang telah disetujui selama pengajuan edit atau hapus masih menunggu. Pengajuan lama yang dibuat tanpa salinan versi asli tetap tersembunyi untuk menjaga agar usulan belum disetujui tidak tayang.

Migrasi menghapus kolom password lama dan mempertahankan ID profil beserta relasi data. Rencanakan perpindahan frontend dan database dalam satu rilis. Gunakan lingkungan Auth dengan konfirmasi email aktif. Akun lama membutuhkan kredensial baru di Supabase Auth dan penautan eksplisit ke profil yang telah diverifikasi oleh administrator. Jangan gunakan kembali password lama. Rotasi juga kredensial atau kunci yang pernah dipakai dari konfigurasi Docker lama.

Untuk menyiapkan Ketua HIMAKALA pertama pada proyek baru, buat akun dengan email yang dikendalikan organisasi melalui Authentication → Users, lalu gunakan UUID Auth yang benar di SQL Editor. Contoh berikut memakai nilai placeholder.

```sql
INSERT INTO public.pengguna (auth_user_id, nama, email, peran, id_divisi)
SELECT u.id, 'Nama Ketua', u.email, 'ketua_himakala', d.id
FROM auth.users u CROSS JOIN public.divisi d
WHERE u.id = '<uuid-auth-terverifikasi>'::uuid AND d.slug = 'bph';
```

Untuk profil lama, jalankan [preflight akun](./database/auth_cutover_preflight.sql) sebagai administrator. Laporannya hanya memuat jumlah akun. Email yang cocok hanya menunjukkan kandidat. Cocokkan profil, peran, dan divisi dengan daftar pengurus resmi. Siapkan akun Auth dan pastikan pemilik dapat login dengan password Auth baru sebelum cutover. Lalu, pada salinan migrasi 04 yang akan dijalankan, tambahkan contoh pengaturan berikut **sesudah `BEGIN;`** dan isi daftar pasangan UUID yang telah diverifikasi.

```sql
SET LOCAL himakala.verified_auth_links = '[
  {"profil_id":"<uuid-profil-lama>","auth_id":"<uuid-auth-terverifikasi>","peran":"ketua_divisi","divisi":"medinfo"}
]';
```

Gunakan `"divisi": null` untuk anggota yang tidak punya divisi. Jangan sertakan password di skrip. Migrasi membatalkan transaksi jika daftar tidak cocok atau satu saja pengurus aktif belum tertaut ke akun Auth dengan email terkonfirmasi. UUID Auth dan email dari Auth dipakai untuk login, sedangkan ID profil, NRP, peran, dan divisi lama tetap dipertahankan. Setelah cutover jalankan lagi preflight dan uji login Email / NRP dengan akun yang disetujui.

Deploy fungsi dari root repo dengan `supabase functions deploy member-auth --project-ref <project-ref> --no-verify-jwt`. Fungsi menerima login NRP dan memeriksa sesi serta peran untuk operasi tambah anggota. Kunci service role hanya digunakan di lingkungan Edge Function.

Kode tiket pendek sebelum migrasi tetap tersedia bagi pengurus di daftar aspirasi. Pengirim dengan kode lama dapat meminta bantuan pengurus. Endpoint publik baru hanya mengembalikan kode, status, tanggal, dan balasan. Pengurus perlu menghindari mencantumkan identitas atau informasi sensitif dalam balasan publik.

Verifikasi dengan [tes SQL di database terisolasi](./tests/README.md) sebelum menghubungkan frontend ke staging.

## Seeder lokal

[Seeder demo](./database/seed/README.md) menyediakan akun yang benar-benar bisa login di Auth lokal, proker, antrean izin, dan contoh data modul untuk pengujian.

## Struktur Enum `peran_pengguna` & 6 Divisi

1. **Enam Divisi Resmi (`public.divisi`)**:
   - `bph` (**BPH**)
   - `luar-negeri` (**Luar Negeri**)
   - `dalam-negeri` (**Dalam Negeri**)
   - `medinfo` (**Media dan Informasi**)
   - `psdm` (**PSDM**)
   - `rstek` (**RSTEK**)

2. **Enam Peran Pengguna (`public.peran_pengguna`)**:
   - `anggota`: User biasa (Anggota HIMAKALA), hanya baca (*read-only*).
   - `pengurus_divisi`: Pengurus per divisi, dapat mengajukan CRUD perkembangan proker divisinya (`status_izin = 'menunggu_izin_kabid'`).
   - `ketua_divisi`: Ketua divisi masing-masing, bebas CRUD proker divisinya tanpa izin (`status_izin = 'disetujui'`) dan berhak menyetujui/menolak pengajuan dari `pengurus_divisi`.
   - `sekretaris`: Sekretaris di divisi BPH, bebas CRUD proker & dokumen tanpa izin siapapun.
   - `bendahara`: Bendahara di divisi BPH, bebas CRUD proker & kas/anggaran tanpa izin siapapun.
   - `ketua_himakala`: Ketua HIMAKALA (sekaligus Ketua BPH), memegang akses penuh CRUD di seluruh 6 divisi dan manajemen akun pengguna.
