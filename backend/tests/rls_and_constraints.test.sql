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
INSERT INTO public.pendaftaran(id,id_proker,nama,nrp,prodi,peran_dipilih,kontak,alasan)
VALUES ('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000011',
  'Peserta sintetis','3125500001','Teknik Informatika','Peserta','fixture@example.invalid','Pengujian');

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
DECLARE division uuid := (SELECT id FROM public.divisi WHERE slug = 'bph');
DECLARE period uuid := (SELECT id FROM public.periode WHERE status_aktif LIMIT 1);
BEGIN
  UPDATE public.dokumen SET visibilitas = 'publik' WHERE nomor_dokumen = 'TEST/01';
  IF NOT FOUND THEN RAISE EXCEPTION 'Sekretaris tidak dapat mengelola dokumen'; END IF;
  PERFORM public.himakala_manage_member('00000000-0000-4000-8000-000000000006',
    'angkat','bendahara',division,period,'Pengurus sintetis','Teknik Informatika');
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

-- Repeat authorization checks under the API database role. A denied write
-- may produce SQLSTATE 42501 or affect zero rows, depending on the policy.
RESET ROLE;
CREATE FUNCTION pg_temp.expect_denied(label text, statement text, must_raise boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER AS $$
DECLARE affected bigint;
BEGIN
  BEGIN
    EXECUTE statement;
    GET DIAGNOSTICS affected = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    RETURN;
  END;
  IF must_raise OR affected <> 0 THEN
    RAISE EXCEPTION 'Akses seharusnya ditolak: %', label;
  END IF;
END;
$$;

INSERT INTO public.proker(id,slug,judul,id_divisi,pic,tanggal_mulai,tanggal_selesai,id_periode,status_izin)
SELECT '00000000-0000-4000-8000-000000000012','fixture-other-pending','Usulan internal Medinfo',
  d.id,'PIC sintetis',current_date,current_date,p.id,'menunggu_izin_kabid'
FROM public.divisi d CROSS JOIN public.periode p WHERE d.slug='medinfo' AND p.status_aktif LIMIT 1;

INSERT INTO public.pendaftaran(id,id_proker,nama,nrp,prodi,peran_dipilih,kontak,alasan)
VALUES ('00000000-0000-4000-8000-000000000023','00000000-0000-4000-8000-000000000012',
  'Pendaftar lintas divisi sintetis','9900001000','Teknik Informatika','Peserta','uji@example.invalid','Uji');

-- Restore the member fixture to an ordinary member after the appointment test.
UPDATE public.pengguna SET peran='anggota',id_divisi=NULL
WHERE id='00000000-0000-4000-8000-000000000006';

SET LOCAL ROLE anon;
SELECT pg_temp.expect_denied('anon membaca profil','SELECT id FROM public.pengguna',true);
SELECT pg_temp.expect_denied('anon membaca calon staf','SELECT id FROM public.himakala_division_staff_candidates()',true);
SELECT pg_temp.expect_denied('anon membaca pendaftar','SELECT id FROM public.pendaftaran',true);
SELECT pg_temp.expect_denied('anon membaca aspirasi','SELECT id FROM public.aspirasi',true);
SELECT pg_temp.expect_denied('anon dapat menyetujui proker',
  'SELECT public.himakala_decide_program(''00000000-0000-4000-8000-000000000012'',true)',true);

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  test_case record;
  actor uuid;
  cross_program constant uuid := '00000000-0000-4000-8000-000000000012';
  published_program constant uuid := '00000000-0000-4000-8000-000000000011';
BEGIN
  FOR test_case IN SELECT * FROM (VALUES
    (1,'ketua_himakala',true,true,true,true),
    (2,'sekretaris',true,false,false,true),
    (3,'bendahara',true,false,false,false),
    (4,'ketua_divisi',false,false,false,false),
    (5,'pengurus_divisi',false,false,false,false),
    (6,'anggota',false,false,false,false),
    (7,NULL,false,false,false,false),
    (8,'pengurus_divisi',true,true,false,false),
    (9,'pengurus_divisi',false,false,true,false)
  ) AS cases(suffix, role_name, sees_pending, sees_registration, moderates_aspiration, reads_directory)
  LOOP
    actor := ('00000000-0000-4000-8000-' || lpad(test_case.suffix::text,12,'0'))::uuid;
    PERFORM set_config('request.jwt.claim.sub',actor::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
    IF public.current_user_role()::text IS DISTINCT FROM test_case.role_name
      THEN RAISE EXCEPTION 'Peran uji keliru untuk fixture %',test_case.suffix; END IF;

    IF EXISTS(SELECT FROM public.proker WHERE id=cross_program) IS DISTINCT FROM test_case.sees_pending
      OR EXISTS(SELECT FROM public.pendaftaran WHERE id='00000000-0000-4000-8000-000000000023')
        IS DISTINCT FROM test_case.sees_registration
      OR EXISTS(SELECT FROM public.aspirasi WHERE id='00000000-0000-4000-8000-000000000021')
        IS DISTINCT FROM test_case.moderates_aspiration
      OR EXISTS(SELECT FROM public.pengguna WHERE id='00000000-0000-4000-8000-000000000007' AND id<>actor)
        IS DISTINCT FROM test_case.reads_directory
    THEN RAISE EXCEPTION 'Visibilitas tidak sesuai untuk fixture %',test_case.suffix; END IF;

    PERFORM pg_temp.expect_denied('ubah peran langsung',
      format('UPDATE public.pengguna SET peran=''ketua_himakala'' WHERE id=%L',actor),true);
    IF test_case.suffix <> 1 THEN
      PERFORM pg_temp.expect_denied('keputusan di luar wewenang',
        format('SELECT public.himakala_decide_program(%L,true)',cross_program),true);
      IF EXISTS(SELECT FROM public.log_aktivitas) THEN RAISE EXCEPTION 'Log terlihat oleh non-Ketua'; END IF;
    END IF;
    IF test_case.suffix NOT IN (1,2) THEN
      PERFORM pg_temp.expect_denied('pengelolaan akun tanpa wewenang',
        'SELECT public.himakala_manage_member(''00000000-0000-4000-8000-000000000006'',''nonaktif'')',true);
      PERFORM pg_temp.expect_denied('ubah dokumen tanpa wewenang',
        'UPDATE public.dokumen SET judul=''Tidak boleh'' WHERE nomor_dokumen=''TEST/01''');
    END IF;
    IF test_case.suffix NOT IN (1,3) THEN
      PERFORM pg_temp.expect_denied('ubah anggaran tanpa wewenang',
        format('UPDATE public.anggaran SET rencana=42 WHERE id_proker=%L',published_program));
    END IF;
    IF test_case.suffix NOT IN (1,2,3,4) THEN
      PERFORM pg_temp.expect_denied('edit langsung tanpa wewenang',
        format('UPDATE public.proker SET judul=''Tidak boleh'' WHERE id=%L',published_program));
      PERFORM pg_temp.expect_denied('hapus langsung tanpa wewenang',
        format('DELETE FROM public.proker WHERE id=%L',published_program));
    END IF;
    IF test_case.suffix IN (6,7,8,9) THEN
      PERFORM pg_temp.expect_denied('pengajuan hapus lintas divisi atau tanpa peran',
        format('SELECT public.himakala_submit_program_change(%L,''hapus'')',published_program),true);
    END IF;
  END LOOP;
END;
$$;

-- Simulate a request with the same Auth subject after staff deactivation.
RESET ROLE;
UPDATE public.pengguna SET status_aktif=false,peran='anggota',id_divisi=NULL
WHERE id='00000000-0000-4000-8000-000000000009';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000009',true);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000009","role":"authenticated"}',true);
DO $$
BEGIN
  IF public.current_user_role() IS NOT NULL OR public.current_user_division() IS NOT NULL
    OR EXISTS(SELECT FROM public.aspirasi)
  THEN RAISE EXCEPTION 'Mantan staf masih punya akses ke aspirasi'; END IF;
  PERFORM pg_temp.expect_denied('ubah aspirasi setelah dinonaktifkan',
    'UPDATE public.aspirasi SET status=''selesai'' WHERE id=''00000000-0000-4000-8000-000000000021''');
END;
$$;

\echo Matriks penolakan peran selesai

DO $$
DECLARE
  chair constant uuid := '00000000-0000-4000-8000-000000000001';
  secretary constant uuid := '00000000-0000-4000-8000-000000000002';
  head constant uuid := '00000000-0000-4000-8000-000000000004';
  staff constant uuid := '00000000-0000-4000-8000-000000000005';
  candidate constant uuid := '00000000-0000-4000-8000-000000000006';
  inactive_candidate constant uuid := '00000000-0000-4000-8000-000000000007';
  other_staff constant uuid := '00000000-0000-4000-8000-000000000008';
  division uuid := (SELECT id FROM public.divisi WHERE slug = 'luar-negeri');
  other_division uuid := (SELECT id FROM public.divisi WHERE slug = 'medinfo');
  period uuid := (SELECT id FROM public.periode WHERE status_aktif LIMIT 1);
  actor uuid;
  blocked_role public.peran_pengguna;
BEGIN
  FOREACH actor IN ARRAY ARRAY[secretary, staff, candidate, inactive_candidate] LOOP
    PERFORM set_config('request.jwt.claim.sub', actor::text, true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', actor, 'role', 'authenticated')::text, true);
    IF EXISTS (SELECT 1 FROM public.himakala_division_staff_candidates()) THEN
      RAISE EXCEPTION 'Daftar calon staf terbaca oleh peran yang salah';
    END IF;
    FOREACH blocked_role IN ARRAY ARRAY['ketua_divisi','pengurus_divisi']::public.peran_pengguna[] LOOP
      PERFORM pg_temp.expect_denied('pengangkatan divisi tanpa wewenang', format(
        'SELECT public.himakala_manage_member(%L,''angkat'',%L,%L,%L,''Staf'',''Teknik Informatika'')',
        candidate, blocked_role, division, period),true);
    END LOOP;
  END LOOP;

  PERFORM set_config('request.jwt.claim.sub', chair::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', chair, 'role', 'authenticated')::text, true);
  PERFORM public.himakala_manage_member(staff,'angkat','ketua_divisi',division,period,'Ketua sintetis','Teknik Informatika');
  PERFORM public.himakala_manage_member(other_staff,'angkat','pengurus_divisi',other_division,period,'Staf sintetis','Teknik Informatika');
  IF NOT EXISTS (SELECT 1 FROM public.pengguna WHERE id = staff AND peran = 'ketua_divisi' AND id_divisi = division)
     OR NOT EXISTS (SELECT 1 FROM public.pengurus WHERE id_pengguna = other_staff AND id_divisi = other_division)
  THEN RAISE EXCEPTION 'Pengangkatan oleh Ketua HIMAKALA belum tersimpan'; END IF;

  PERFORM set_config('request.jwt.claim.sub', head::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', head, 'role', 'authenticated')::text, true);
  IF NOT EXISTS (SELECT 1 FROM public.himakala_division_staff_candidates() WHERE id = candidate)
     OR EXISTS (SELECT 1 FROM public.himakala_division_staff_candidates() WHERE id IN (staff, inactive_candidate, other_staff))
     OR EXISTS (SELECT 1 FROM public.pengguna WHERE id = candidate)
  THEN RAISE EXCEPTION 'Visibilitas calon staf tidak sesuai'; END IF;
  PERFORM pg_temp.expect_denied('ketua divisi mengangkat ketua', format(
    'SELECT public.himakala_manage_member(%L,''angkat'',''ketua_divisi'',%L,%L,''Ketua'',''Teknik Informatika'')',
    candidate, division, period),true);
  PERFORM pg_temp.expect_denied('ketua divisi mengangkat lintas divisi', format(
    'SELECT public.himakala_manage_member(%L,''angkat'',''pengurus_divisi'',%L,%L,''Staf'',''Teknik Informatika'')',
    candidate, other_division, period),true);
  PERFORM pg_temp.expect_denied('ketua divisi menarik staf divisi lain', format(
    'SELECT public.himakala_manage_member(%L,''angkat'',''pengurus_divisi'',%L,%L,''Staf'',''Teknik Informatika'')',
    other_staff, division, period),true);
  PERFORM pg_temp.expect_denied('ketua divisi mengangkat anggota nonaktif', format(
    'SELECT public.himakala_manage_member(%L,''angkat'',''pengurus_divisi'',%L,%L,''Staf'',''Teknik Informatika'')',
    inactive_candidate, division, period),true);
  PERFORM public.himakala_manage_member(candidate,'angkat','pengurus_divisi',division,period,'Staf sintetis','Teknik Informatika');
  IF NOT EXISTS (SELECT 1 FROM public.pengurus WHERE id_pengguna = candidate AND id_divisi = division AND id_periode = period)
     OR EXISTS (SELECT 1 FROM public.himakala_division_staff_candidates() WHERE id = candidate)
  THEN RAISE EXCEPTION 'Pengangkatan staf oleh ketua divisi belum tersimpan'; END IF;
END;
$$;

\echo Alur pengangkatan pengurus selesai

-- Keep these checks last so a catalog regression does not mask the role audit.
SET LOCAL ROLE anon;
SELECT set_config('himakala_test.published_without_backup',
  public.himakala_is_program_published('00000000-0000-4000-8000-000000000011')::text,true);
DO $$
BEGIN
  IF public.himakala_register_event('00000000-0000-4000-8000-000000000025',
    '00000000-0000-4000-8000-000000000011','Peserta sintetis','3125500001','Teknik Informatika',
    'Peserta','fixture@example.invalid','Pengujian') IS NULL
  THEN RAISE EXCEPTION 'Proker publik tanpa usulan gagal menerima pendaftaran'; END IF;
END;
$$;
RESET ROLE;
INSERT INTO public.himakala_program_backup(program_id,published_fields)
SELECT id,to_jsonb(p) FROM public.proker p WHERE slug='fixture-published';
UPDATE public.proker SET status_izin='menunggu_izin_kabid',aksi_pengajuan='ubah'
WHERE slug='fixture-published';
SET LOCAL ROLE anon;
DO $$
DECLARE
  blocked uuid;
  original_visible boolean := current_setting('himakala_test.published_without_backup')::boolean;
  pending_edit_visible boolean := public.himakala_is_program_published('00000000-0000-4000-8000-000000000011');
  other_pending_visible boolean := public.himakala_is_program_published('00000000-0000-4000-8000-000000000012');
BEGIN
  IF NOT original_visible OR NOT pending_edit_visible OR other_pending_visible
  THEN RAISE EXCEPTION 'Pemeriksaan publikasi tidak mengisolasi ID proker (publik tanpa usulan %, publik dengan usulan %, usulan divisi lain %)',
    original_visible,pending_edit_visible,other_pending_visible; END IF;
  IF public.himakala_register_event('00000000-0000-4000-8000-000000000024',
    '00000000-0000-4000-8000-000000000011','Peserta sintetis','3125500001','Teknik Informatika',
    'Peserta','fixture@example.invalid','Pengujian') IS NULL
  THEN RAISE EXCEPTION 'Pendaftaran publik yang sah tidak tersimpan'; END IF;
  FOREACH blocked IN ARRAY ARRAY[
    '00000000-0000-4000-8000-000000000012'::uuid,
    '00000000-0000-4000-8000-000000000099'::uuid
  ] LOOP
    BEGIN
      PERFORM public.himakala_register_event(gen_random_uuid(),blocked,'Peserta sintetis',
        '3125500001','Teknik Informatika','Peserta','fixture@example.invalid','Pengujian');
      RAISE EXCEPTION 'Pendaftaran diterima untuk proker yang tidak dipublikasikan: %',blocked;
    EXCEPTION WHEN invalid_parameter_value THEN
      IF SQLERRM <> 'Pendaftaran tidak valid' THEN RAISE; END IF;
    END;
  END LOOP;
END;
$$;

RESET ROLE;
INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
  ('00000000-0000-4000-8000-000000000010','web-admin@example.invalid',now());
INSERT INTO public.pengguna(id,auth_user_id,nama,email,peran)
VALUES ('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000010',
  'Admin Web sintetis','web-admin@example.invalid','admin_web');
UPDATE auth.users SET email_confirmed_at = now() WHERE id = '00000000-0000-4000-8000-000000000006';

SET LOCAL ROLE anon;
SELECT pg_temp.expect_denied('anon mengubah pengaturan',
  'SELECT public.himakala_update_web_settings(''Portal Uji'',''Pengumuman'')',true);
SELECT pg_temp.expect_denied('anon mengangkat Ketua',
  'SELECT public.himakala_appoint_chair(''00000000-0000-4000-8000-000000000006'')',true);

SET LOCAL ROLE authenticated;
DO $$
DECLARE
  old_chair constant uuid := '00000000-0000-4000-8000-000000000001';
  new_chair constant uuid := '00000000-0000-4000-8000-000000000006';
  web_admin constant uuid := '00000000-0000-4000-8000-000000000010';
  actor uuid;
  bph uuid := (SELECT id FROM public.divisi WHERE slug = 'bph');
  period uuid := (SELECT id FROM public.periode WHERE status_aktif);
BEGIN
  FOREACH actor IN ARRAY ARRAY[old_chair,'00000000-0000-4000-8000-000000000002'::uuid,
    '00000000-0000-4000-8000-000000000004'::uuid,new_chair] LOOP
    PERFORM set_config('request.jwt.claim.sub',actor::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
    PERFORM pg_temp.expect_denied('pengangkatan Ketua tanpa wewenang', format('SELECT public.himakala_appoint_chair(%L)',new_chair),true);
    PERFORM pg_temp.expect_denied('ubah pengaturan tanpa wewenang','SELECT public.himakala_update_web_settings(''A'','''')',true);
    PERFORM pg_temp.expect_denied('pengangkatan Ketua melalui alur lama',format(
      'SELECT public.himakala_manage_member(%L,''angkat'',''ketua_himakala'',%L,%L,''Ketua'',''Teknik Informatika'')',
      new_chair,bph,period),true);
    IF EXISTS (SELECT 1 FROM public.himakala_chair_candidates()) OR EXISTS (SELECT 1 FROM public.pengguna WHERE id=web_admin)
    THEN RAISE EXCEPTION 'Data Admin Web atau daftar calon Ketua terbuka'; END IF;
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub',old_chair::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',old_chair,'role','authenticated')::text,true);
  PERFORM pg_temp.expect_denied('Ketua menghapus Admin Web',format('SELECT public.himakala_manage_member(%L,''hapus'')',web_admin),true);

  PERFORM set_config('request.jwt.claim.sub',web_admin::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',web_admin,'role','authenticated')::text,true);
  IF NOT EXISTS (SELECT 1 FROM public.himakala_chair_candidates() WHERE id = new_chair)
    OR EXISTS (SELECT 1 FROM public.himakala_chair_candidates() WHERE id IN (old_chair,web_admin))
    OR EXISTS (SELECT 1 FROM public.aspirasi)
    OR EXISTS (SELECT 1 FROM public.dokumen WHERE visibilitas = 'internal')
    OR EXISTS (SELECT 1 FROM public.anggaran WHERE status_persetujuan = 'draf')
    OR EXISTS (SELECT 1 FROM public.log_aktivitas WHERE peran_pengguna <> 'admin_web')
  THEN RAISE EXCEPTION 'Akses Admin Web melebihi kebutuhan teknis atau calon tidak tersedia'; END IF;
  PERFORM pg_temp.expect_denied('Admin Web mengubah peran langsung',format(
    'UPDATE public.pengguna SET peran=''ketua_himakala'' WHERE id=%L',new_chair),true);
  PERFORM pg_temp.expect_denied('Admin Web mengelola anggota',format('SELECT public.himakala_manage_member(%L,''nonaktif'')',new_chair),true);
  PERFORM pg_temp.expect_denied('Admin Web menyetujui proker',
    'SELECT public.himakala_decide_program(''00000000-0000-4000-8000-000000000012'',true)',true);
  PERFORM public.himakala_update_web_settings('Portal Uji','Pengumuman uji');
  PERFORM public.himakala_appoint_chair(new_chair);
  IF NOT EXISTS (SELECT 1 FROM public.log_aktivitas WHERE id_pengguna = web_admin AND aksi = 'ANGKAT_KETUA'
    AND objek LIKE '%' || new_chair::text || '%' AND objek LIKE '%' || old_chair::text || '%')
    OR NOT EXISTS (SELECT 1 FROM public.log_aktivitas WHERE id_pengguna = web_admin AND aksi = 'UBAH_PENGATURAN_WEB')
    OR NOT EXISTS (SELECT 1 FROM public.pengurus WHERE id_pengguna = new_chair AND id_divisi = bph AND id_periode = period
      AND jabatan = 'Ketua HIMAKALA')
  THEN RAISE EXCEPTION 'Log atau struktur hasil pengangkatan belum tersimpan'; END IF;
  PERFORM set_config('request.jwt.claim.sub',old_chair::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',old_chair,'role','authenticated')::text,true);
  IF public.current_user_role() IS DISTINCT FROM 'anggota' THEN RAISE EXCEPTION 'Hak Ketua sebelumnya belum dicabut'; END IF;
  PERFORM set_config('request.jwt.claim.sub',new_chair::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',new_chair,'role','authenticated')::text,true);
  IF public.current_user_role() IS DISTINCT FROM 'ketua_himakala' OR public.current_user_division() IS DISTINCT FROM bph
    OR (SELECT count(*) FROM public.pengguna WHERE peran = 'ketua_himakala') <> 1
  THEN RAISE EXCEPTION 'Kewenangan Ketua baru tidak sesuai'; END IF;
END;
$$;

SET LOCAL ROLE anon;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.himakala_web_settings WHERE nama_portal = 'Portal Uji' AND pengumuman = 'Pengumuman uji')
  THEN RAISE EXCEPTION 'Pengaturan yang disimpan tidak dapat dibaca publik'; END IF;
END;
$$;
\echo Alur Admin Web dan pergantian Ketua selesai
ROLLBACK;
