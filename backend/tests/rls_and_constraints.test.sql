-- Run with psql ON_ERROR_STOP on a disposable database after applying the schema and migration 04.
BEGIN;

INSERT INTO auth.users(id, email) VALUES
  ('00000000-0000-4000-8000-000000000001','chair@example.invalid'),
  ('00000000-0000-4000-8000-000000000002','secretary@example.invalid'),
  ('00000000-0000-4000-8000-000000000003','finance@example.invalid'),
  ('00000000-0000-4000-8000-000000000004','division@example.invalid'),
  ('00000000-0000-4000-8000-000000000005','staff@example.invalid'),
  ('00000000-0000-4000-8000-000000000006','student@example.invalid'),
  ('00000000-0000-4000-8000-000000000007','inactive@example.invalid'),
  ('00000000-0000-4000-8000-000000000008','media@example.invalid'),
  ('00000000-0000-4000-8000-000000000009','domestic@example.invalid');

INSERT INTO public.pengguna(id,auth_user_id,nama,email,peran,id_divisi,status_aktif)
SELECT u.id,u.id,'Profil sintetis',u.email,t.peran::public.peran_pengguna,d.id,t.active
FROM (VALUES
  ('chair@example.invalid','ketua_himakala','bph',true),
  ('secretary@example.invalid','sekretaris','bph',true),
  ('finance@example.invalid','bendahara','bph',true),
  ('division@example.invalid','ketua_divisi','luar-negeri',true),
  ('staff@example.invalid','pengurus_divisi','luar-negeri',true),
  ('student@example.invalid','anggota',null,true),
  ('inactive@example.invalid','anggota',null,false),
  ('media@example.invalid','pengurus_divisi','medinfo',true),
  ('domestic@example.invalid','pengurus_divisi','dalam-negeri',true)
) AS t(email,peran,slug,active)
JOIN auth.users u ON t.email = u.email
LEFT JOIN public.divisi d ON d.slug = t.slug;

INSERT INTO public.proker(id,slug,judul,id_divisi,pic,tanggal_mulai,tanggal_selesai,id_periode)
SELECT '00000000-0000-4000-8000-000000000011','fixture-published','Program asli',d.id,'PIC sintetis',current_date,current_date,p.id
FROM public.divisi d JOIN public.periode p ON p.status_aktif WHERE d.slug = 'luar-negeri' LIMIT 1;
INSERT INTO public.dokumen(judul,kategori,nomor_dokumen,visibilitas,id_periode)
SELECT 'Fixture internal','SK','TEST/01','internal',id FROM public.periode WHERE status_aktif LIMIT 1;
INSERT INTO public.anggaran(id_proker,status_persetujuan)
VALUES ('00000000-0000-4000-8000-000000000011','draf');
INSERT INTO public.berita(slug,judul,penulis,status_terbit)
VALUES ('fixture-draft','Draf sintetis','Medinfo',false);
INSERT INTO public.aspirasi(nomor_pelacakan,kategori,isi)
VALUES ('ASP-2026-TEST','Fasilitas & Kegiatan','Tiket sintetis dengan kode pendek historis.');

SET LOCAL ROLE anon;
DO $$
DECLARE receipt jsonb;
DECLARE retried jsonb;
DECLARE tracked jsonb;
BEGIN
  IF has_table_privilege('public.pengguna','SELECT') OR has_table_privilege('public.aspirasi','SELECT')
    OR has_table_privilege('public.pendaftaran','SELECT') THEN RAISE EXCEPTION 'Data privat dapat dibaca anon'; END IF;
  IF EXISTS (SELECT 1 FROM public.dokumen WHERE judul = 'Fixture internal')
    OR EXISTS (SELECT 1 FROM public.anggaran WHERE status_persetujuan = 'draf')
    OR EXISTS (SELECT 1 FROM public.berita WHERE slug = 'fixture-draft')
    THEN RAISE EXCEPTION 'Anon dapat melihat konten belum publik'; END IF;

  receipt := public.himakala_submit_aspiration('00000000-0000-4000-8000-000000000021',
    'Akademik & Organisasi','Aspirasi sintetis yang cukup panjang',true,'Nama sintetis','Kontak sintetis');
  retried := public.himakala_submit_aspiration('00000000-0000-4000-8000-000000000021',
    'Akademik & Organisasi','Aspirasi sintetis yang cukup panjang',true,'Nama sintetis','Kontak sintetis');
  IF receipt IS NULL OR receipt IS DISTINCT FROM retried THEN RAISE EXCEPTION 'Simpan ulang tidak konsisten'; END IF;
  tracked := public.himakala_track_aspiration(receipt->>'nomor_pelacakan');
  IF tracked IS NULL OR tracked ?| ARRAY['id','nama_pengirim','kontak_opsional','isi']
    OR tracked->>'status' <> 'diterima' THEN RAISE EXCEPTION 'Respons pelacakan tidak aman'; END IF;
  IF public.himakala_track_aspiration('ASP-2026-TEST') IS NOT NULL THEN
    RAISE EXCEPTION 'Kode pelacakan pendek masih dilayani';
  END IF;
  IF public.himakala_register_event('00000000-0000-4000-8000-000000000022',
    '00000000-0000-4000-8000-000000000011','Peserta sintetis','3125500001','Teknik Informatika',
    'Peserta','fixture@example.invalid','Pengujian') IS NULL
  THEN RAISE EXCEPTION 'Pendaftaran tidak tersimpan'; END IF;
END;
$$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000006',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000006","role":"authenticated"}',true);
DO $$
BEGIN
  IF public.current_user_role() IS DISTINCT FROM 'anggota' OR (SELECT count(*) FROM public.pengguna) <> 1
    OR EXISTS(SELECT 1 FROM public.aspirasi) OR EXISTS(SELECT 1 FROM public.dokumen WHERE visibilitas = 'internal')
    OR EXISTS(SELECT 1 FROM public.pendaftaran) OR has_table_privilege('public.pengguna','UPDATE')
  THEN RAISE EXCEPTION 'Hak anggota tidak sesuai'; END IF;
END;
$$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000005',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated"}',true);
DO $$
BEGIN
  PERFORM public.himakala_submit_program_change('00000000-0000-4000-8000-000000000011',
    'ubah','Usulan perubahan','Penjelasan','PIC sintetis','berjalan',40);
  IF NOT EXISTS (SELECT 1 FROM public.proker WHERE slug = 'fixture-published'
    AND status_izin = 'menunggu_izin_kabid') THEN RAISE EXCEPTION 'Usulan belum masuk antrean'; END IF;
  BEGIN
    PERFORM public.himakala_decide_program('00000000-0000-4000-8000-000000000011',true);
    RAISE EXCEPTION 'Staf dapat menyetujui proker';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000008',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000008","role":"authenticated"}',true);
DO $$
BEGIN
  UPDATE public.berita SET status_terbit = true WHERE slug = 'fixture-draft';
  IF NOT FOUND THEN RAISE EXCEPTION 'Medinfo tidak dapat menerbitkan berita'; END IF;
  IF EXISTS (SELECT 1 FROM public.aspirasi) OR EXISTS (SELECT 1 FROM public.proker WHERE slug = 'fixture-published')
    THEN RAISE EXCEPTION 'Medinfo dapat melihat data divisi lain'; END IF;
END;
$$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated"}',true);
DO $$
BEGIN
  PERFORM public.himakala_decide_program('00000000-0000-4000-8000-000000000011',false);
  IF NOT EXISTS (SELECT 1 FROM public.proker WHERE slug = 'fixture-published'
    AND judul = 'Program asli' AND progres = 0 AND status_izin = 'disetujui')
    THEN RAISE EXCEPTION 'Penolakan tidak memulihkan proker asli'; END IF;
END;
$$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}',true);
DO $$
BEGIN
  UPDATE public.anggaran SET realisasi = 50 WHERE id_proker = '00000000-0000-4000-8000-000000000011';
  IF NOT FOUND THEN RAISE EXCEPTION 'Bendahara tidak dapat mengelola anggaran'; END IF;
  UPDATE public.dokumen SET visibilitas = 'publik' WHERE nomor_dokumen = 'TEST/01';
  IF FOUND THEN RAISE EXCEPTION 'Bendahara dapat mengelola dokumen'; END IF;
END;
$$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
DO $$
DECLARE division uuid := (SELECT id FROM public.divisi WHERE slug = 'luar-negeri');
DECLARE period uuid := (SELECT id FROM public.periode WHERE status_aktif LIMIT 1);
BEGIN
  UPDATE public.dokumen SET visibilitas = 'publik' WHERE nomor_dokumen = 'TEST/01';
  IF NOT FOUND THEN RAISE EXCEPTION 'Sekretaris tidak dapat mengelola dokumen'; END IF;
  PERFORM public.himakala_manage_member('00000000-0000-4000-8000-000000000006',
    'angkat','pengurus_divisi',division,period,'Pengurus sintetis','Teknik Informatika');
  IF NOT EXISTS (SELECT 1 FROM public.pengurus WHERE id_pengguna = '00000000-0000-4000-8000-000000000006')
    THEN RAISE EXCEPTION 'Struktur pengurus belum tersimpan'; END IF;
  BEGIN
    PERFORM public.himakala_manage_member('00000000-0000-4000-8000-000000000001','nonaktif');
    RAISE EXCEPTION 'Sekretaris dapat menonaktifkan ketua';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000009',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000009","role":"authenticated"}',true);
DO $$
BEGIN
  UPDATE public.aspirasi SET status = 'diproses', tanggapan = 'Ditangani'
    WHERE id = '00000000-0000-4000-8000-000000000021' AND nama_pengirim IS NULL AND kontak_opsional IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Aspirasi anonim atau izin Dalam Negeri tidak sesuai'; END IF;
END;
$$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000007',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000007","role":"authenticated"}',true);
DO $$
BEGIN
  IF public.current_user_role() IS NOT NULL OR EXISTS(SELECT 1 FROM public.aspirasi)
    THEN RAISE EXCEPTION 'Akun nonaktif masih punya hak akses'; END IF;
END;
$$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.log_aktivitas WHERE objek = 'aspirasi' AND peran_pengguna = 'pengurus_divisi')
    OR NOT EXISTS (SELECT 1 FROM public.pendaftaran WHERE nama = 'Peserta sintetis')
    THEN RAISE EXCEPTION 'Akses Ketua HIMAKALA atau log aktivitas tidak sesuai'; END IF;
END;
$$;

ROLLBACK;
