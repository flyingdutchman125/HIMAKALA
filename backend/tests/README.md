# Tes Auth dan RLS

Jalankan pada database Supabase lokal yang khusus dipakai untuk tes. Terapkan skema dasar dan migrasi 04 terlebih dahulu. Dari root proyek, gunakan URL PostgreSQL lokal yang disediakan oleh Supabase CLI.

```bash
psql "$HIMAKALA_TEST_DB_URL" -X -v ON_ERROR_STOP=1 -f backend/tests/rls_and_constraints.test.sql
```

Tes menambahkan data sintetis di dalam transaksi yang di-rollback. Cakupannya meliputi akses anonim, peran anggota dan pengurus, isolasi divisi, antrean proker, pelacakan tiket, pendaftaran publik, dan log aktivitas.
