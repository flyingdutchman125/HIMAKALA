# Panduan Operasional Kepengurusan & Keanggotaan HIMAKALA

Dokumen ini adalah panduan operasional bagi anggota dan pengurus **HIMAKALA PSDKU Lamongan (PENS)** dalam menggunakan sistem informasi dan transparansi berbasis **6 Divisi** dan **Database Supabase**.

---

## 1. Registrasi Anggota Biasa & Cara Login

### A. Registrasi Mandiri Anggota Biasa (`anggota`)
Mahasiswa PSDKU Lamongan PENS dapat mendaftar langsung sebagai **Anggota Aktif HIMAKALA** dengan langkah berikut:
1. Klik tombol **Registrasi** di bagian kanan atas *Top Bar* atau tab **Registrasi Anggota** pada jendela autentikasi.
2. Isi formulir pendaftaran wajib:
   - **NRP Mahasiswa** (`8-14` digit angka, contoh: `3124500021`)
   - **No. WhatsApp (WA)** aktif (contoh: `081234567890`)
   - **Email Kampus PENS** (`@*.student.pens.ac.id` atau `@student.pens.ac.id`, contoh: `mozakiibrahim@it.student.pens.ac.id`)
   - **Nama Lengkap** (opsional, otomatis terformat dari email kampus jika dikosongkan)
   - **Password** & **Konfirmasi Password (2 kali)** (minimal 6 karakter dan wajib sama persis)
3. Setelah berhasil mendaftar, akun otomatis berstatus **Anggota Aktif HIMAKALA (`anggota`)**.

### B. Cara Login (Anggota & Pengurus)
1. Klik tombol **Login** di pojok kiri bawah *sidebar* atau di bagian kanan atas *Top Bar*.
2. Masukkan **Email Kampus / Email Pengurus** atau **NRP** beserta **Password** akun Anda.
3. Sistem secara otomatis membaca kolom `peran` (enum `peran_pengguna`), `status_aktif`, dan `id_divisi` dari tabel `public.pengguna` di database Supabase.

---

## 2. Pembagian 6 Divisi & Hak Akses (`peran_pengguna`)

| Peran (`peran_pengguna`) | Divisi | Hak CRUD Proker | Hak Kelola Anggota & Pengurus | Menu Sidebar yang Muncul |
| :--- | :--- | :--- | :--- | :--- |
| **Anggota (`anggota`)** | - | Tidak bisa mengedit (Hanya melihat web) | Tidak ada | `Beranda`, `Program Kerja`, `Kas & Dokumen`, `6 Divisi`, `Berita`, `Aspirasi` |
| **Admin Web (`admin_web`)** | - | Tidak ada | Menetapkan Ketua HIMAKALA | `Pengaturan Web`, `Angkat Ketua HIMAKALA`, `Log Aktivitas` |
| **Ketua HIMAKALA (`ketua_himakala`)** | **BPH** (Ketua BPH) | **Bebas CRUD Tanpa Izin** untuk seluruh 6 divisi | **Dapat menambah Anggota & mengangkat Pengurus** | `Proker 6 Divisi`, `Izin Proker`, `Kas & Anggaran`, `Dokumen & SK`, `Angkat Pengurus`, `Anggota Aktif`, `Berita Medinfo`, `Aspirasi Anggota` |
| **Sekretaris (`sekretaris`)** | **BPH** | **Bebas CRUD Tanpa Izin** | Dapat menambah anggota dan mengangkat Sekretaris atau Bendahara BPH | `CRUD Proker`, `Dokumen & SK`, `Angkat Pengurus`, `Anggota Aktif` |
| **Bendahara (`bendahara`)** | **BPH** | **Bebas CRUD Tanpa Izin** | Tidak ada | `CRUD Proker`, `Kas & Anggaran` |
| **Ketua Divisi (`ketua_divisi`)** | **Luar Negeri, Dalam Negeri, Media dan Informasi, PSDM, RSTEK** | **Bebas CRUD Tanpa Izin** untuk divisinya + **Memberi Izin** pengajuan pengurus divisinya | Dapat mengangkat staf divisinya pada periode aktif | `CRUD Proker <Divisi>`, `Izin <Divisi>`, `Angkat Staf`, serta menu fungsional divisinya |
| **Pengurus Divisi (`pengurus_divisi`)** | **BPH, Luar Negeri, Dalam Negeri, Media dan Informasi, PSDM, RSTEK** | **CRUD Atas Izin Ketua Divisi** (`menunggu_izin_kabid`) | Tidak ada | `Proker <Divisi> (Izin)`, serta menu fungsional divisinya |

---

## 3. Syarat & Alur Pengangkatan Pengurus HIMAKALA

Admin Web menetapkan Ketua HIMAKALA dari anggota aktif dengan email terkonfirmasi dan program studi yang tercatat. Penetapan berlaku untuk periode aktif. Ketua sebelumnya kembali menjadi anggota dan riwayat kepengurusan periode terdahulu tetap tersimpan. Identitas pelaksana, Ketua lama, Ketua baru, dan periode dicatat di **Log Aktivitas**.

1. Ketua HIMAKALA atau Sekretaris menambah calon melalui **Anggota Aktif**. Calon harus terdaftar dan berstatus aktif.
2. Ketua HIMAKALA memilih **Ketua Divisi** di menu **Angkat Pengurus**, memilih calon dan divisinya, lalu mengisi jabatan. Opsi **Staf Divisi (opsional)** tersedia bila Ketua HIMAKALA perlu membantu mengisi posisi staf.
3. Ketua divisi yang sudah diangkat dapat membuka **Angkat Staf** pada periode aktif. Ia memilih anggota aktif yang belum ditempatkan atau sudah berada di divisinya. Peran dan divisi tujuan ditetapkan otomatis. Ia mengisi jabatan, lalu menyimpan.
4. Saat akun dinonaktifkan melalui **Anggota Aktif**, jabatan periode aktif dicabut dan perannya dikembalikan menjadi `anggota`.
