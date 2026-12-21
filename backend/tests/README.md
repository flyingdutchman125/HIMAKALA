# Tes Auth dan RLS

Jalankan pada database Supabase lokal yang khusus dipakai untuk tes. Terapkan skema dasar, migrasi 04, migrasi katalog proker, dan migrasi perbaikan ID publikasi terlebih dahulu. Dari root proyek, gunakan URL PostgreSQL lokal yang disediakan oleh Supabase CLI.

```bash
psql "$HIMAKALA_TEST_DB_URL" -X -v ON_ERROR_STOP=1 -f backend/tests/rls_and_constraints.test.sql
```

Tes menambahkan data sintetis di dalam transaksi yang di-rollback. Cakupannya meliputi akses anonim, peran anggota dan pengurus, isolasi divisi, antrean proker, pelacakan tiket, pendaftaran publik, dan log aktivitas.

Matriks penolakan memeriksa pembacaan baris privat, operasi yang harus memengaruhi nol baris, serta RPC yang wajib menolak dengan SQLSTATE 42501. Tes juga memakai subjek Auth yang sama sebelum dan sesudah staf dinonaktifkan untuk memeriksa bahwa hak lama dicabut. Pemeriksaan publikasi dan pendaftaran dijalankan terakhir agar kegagalannya tidak menutupi hasil matriks peran.
