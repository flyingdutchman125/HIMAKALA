# Direktori Data Awal Database (`backend/database/seed/`)

Direktori ini berisi skrip SQL untuk mengisi data awal (*seed data*) ke database PostgreSQL saat inisialisasi lingkungan pengembangan maupun produksi awal.

---

## Data Awal yang Dipertahankan dari Repo Lama (Bagian 2.1 & 12 PRD)

Skrip `01_seed_divisions.sql` mempertahankan struktur **6 Divisi HIMAKALA** dari repositori lama (`src/data/divisions.ts`):

1. **`leadership`** - Kepemimpinan (`from-purple-500 to-pink-500`)
2. **`finance`** - Keuangan (`from-green-500 to-emerald-500`)
3. **`events`** - Acara & Program (`from-blue-500 to-cyan-500`)
4. **`media`** - Media & Komunikasi (`from-orange-500 to-red-500`)
5. **`it`** - IT & Teknologi (`from-indigo-500 to-blue-500`)
6. **`pr`** - Public Relations (`from-rose-500 to-pink-500`)

---

## Aturan Verifikasi Data Sebelum Rilis Produksi

Sesuai temuan audit pada **Bagian 2.1 PRD**:
- Dilarang menyertakan nama pengurus placeholder `"Entitas"` pada seed produksi.
- Seluruh tautan Instagram dan LinkedIn pengurus harus mengarah ke profil valid atau dikosongkan (`NULL`), bukan tautan generik `https://instagram.com`.
- Pastikan minimal satu periode kepengurusan aktif (misal: `Periode 2026/2027`) telah dibuat di `02_seed_periods.sql`.

# Seeder demo di Supabase lokal

`01_seed_initial_data.sql` menyiapkan periode dan enam divisi. Untuk data demo, gunakan stack Supabase Docker lokal yang khusus untuk uji, dengan skema dasar dan migrasi 04 sudah terpasang. Jalankan dari root repo. Masukkan password demo khusus untuk lingkungan ini di prompt terminal dan jangan pakai password akun sehari-hari.

```zsh
read -rs 'HIMAKALA_DEMO_PASSWORD?Password demo lokal (14–64 karakter): '
export HIMAKALA_DEMO_PASSWORD
supabase status --output json | node backend/scripts/seed-demo.mjs HIMAKALA
unset HIMAKALA_DEMO_PASSWORD
```

Ganti `HIMAKALA` dengan `project_id` stack lokal jika berbeda. Seeder memeriksa alamat API loopback, port Docker stack, dan memastikan tidak ada akun di luar fixture demo. Jika menjalankan ulang dengan password demo yang berbeda, hanya kredensial fixture demo yang diperbarui.

| Akun | Email lokal | NRP |
| --- | --- | --- |
| Ketua HIMAKALA | `ketua@himakala.example.invalid` | `9900000001` |
| Sekretaris | `sekretaris@himakala.example.invalid` | `9900000002` |
| Bendahara | `bendahara@himakala.example.invalid` | `9900000003` |
| Ketua dan staf Luar Negeri | `ketua-luar-negeri@himakala.example.invalid`, `staf-luar-negeri@himakala.example.invalid` | `9900000004`–`9900000005` |
| Ketua dan staf Dalam Negeri | `ketua-dalam-negeri@himakala.example.invalid`, `staf-dalam-negeri@himakala.example.invalid` | `9900000006`–`9900000007` |
| Ketua dan staf Medinfo | `ketua-medinfo@himakala.example.invalid`, `staf-medinfo@himakala.example.invalid` | `9900000008`–`9900000009` |
| Ketua dan staf PSDM | `ketua-psdm@himakala.example.invalid`, `staf-psdm@himakala.example.invalid` | `9900000010`–`9900000011` |
| Ketua dan staf RSTEK | `ketua-rstek@himakala.example.invalid`, `staf-rstek@himakala.example.invalid` | `9900000012`–`9900000013` |
| Anggota biasa | `anggota@himakala.example.invalid` | `9900000014` |

Data pelengkap mencakup satu proker publik per divisi, lima usulan izin, anggaran, dokumen publik dan internal, berita publik dan draf, satu aspirasi anonim, serta satu pendaftaran anggota. Jalankan fungsi `member-auth` di stack lokal untuk login NRP. Login email cukup memakai layanan Supabase Auth lokal.

