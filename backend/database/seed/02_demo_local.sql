-- Executed by backend/scripts/seed-demo.mjs. Do not add to database migrations.
BEGIN;
CREATE TEMP TABLE demo_profiles ON COMMIT DROP AS
SELECT * FROM jsonb_to_recordset(:'fixtures'::jsonb) AS fixture(
  auth_id uuid, email text, nama text, nrp text, prodi text,
  peran public.peran_pengguna, divisi text, jabatan text
);

DO $$
BEGIN
  IF (SELECT count(*) FROM demo_profiles) <> 14
    OR EXISTS (
      SELECT 1 FROM demo_profiles f
      LEFT JOIN auth.users a ON a.id = f.auth_id AND a.email = f.email
      WHERE coalesce(a.raw_app_meta_data->>'himakala_demo', 'false') <> 'true'
    )
    OR EXISTS (
      SELECT 1 FROM public.pengguna p LEFT JOIN auth.users a ON a.id = p.auth_user_id
      WHERE coalesce(a.raw_app_meta_data->>'himakala_demo', 'false') <> 'true'
    )
  THEN RAISE EXCEPTION 'Database ini bukan fixture demo'; END IF;
END;
$$;

INSERT INTO public.pengguna(auth_user_id,email,nama,nrp,prodi,peran,id_divisi)
SELECT f.auth_id,f.email,f.nama,f.nrp,f.prodi,f.peran,d.id
FROM demo_profiles f LEFT JOIN public.divisi d ON d.slug = f.divisi
ON CONFLICT (auth_user_id) DO UPDATE SET nama = excluded.nama, nrp = excluded.nrp,
  prodi = excluded.prodi, peran = excluded.peran, id_divisi = excluded.id_divisi, status_aktif = true;

INSERT INTO public.pengurus(id_pengguna,nama,jabatan,prodi,id_divisi,id_periode)
SELECT p.id,f.nama,f.jabatan,f.prodi,p.id_divisi,period.id
FROM demo_profiles f JOIN public.pengguna p ON p.auth_user_id = f.auth_id
CROSS JOIN public.periode period WHERE f.peran <> 'anggota' AND period.status_aktif
ON CONFLICT (id_pengguna,id_periode) WHERE id_pengguna IS NOT NULL DO NOTHING;

CREATE TEMP TABLE demo_programs ON COMMIT DROP AS
SELECT d.id AS division_id, d.slug, d.nama, v.title, v.progress,
  v.status::public.status_proker, v.ordinal, p.id AS period_id
FROM (VALUES
  ('bph','Rapat koordinasi kepengurusan',100,'selesai',1),
  ('luar-negeri','Temu organisasi mitra',35,'berjalan',2),
  ('dalam-negeri','Forum aspirasi mahasiswa',20,'berjalan',3),
  ('medinfo','Lokakarya publikasi digital',0,'direncanakan',4),
  ('psdm','Pelatihan pengurus baru',60,'berjalan',5),
  ('rstek','Pameran proyek teknologi',0,'direncanakan',6)
) AS v(division,title,progress,status,ordinal)
JOIN public.divisi d ON d.slug = v.division
CROSS JOIN public.periode p WHERE p.status_aktif;

INSERT INTO public.proker(slug,judul,deskripsi,id_divisi,pic,tanggal_mulai,tanggal_selesai,
  status,progres,tahap_selesai,total_tahap,id_periode,status_izin,aksi_pengajuan,pengusul_peran)
SELECT 'demo-' || d.slug || CASE WHEN v.pending THEN '-usulan' ELSE '' END,
  '[DEMO] ' || CASE WHEN v.pending THEN 'Usulan ' ELSE '' END || d.title,
  'Contoh kegiatan untuk pengujian lokal.',d.division_id,'Tim demo ' || d.nama,
  current_date + d.ordinal,current_date + d.ordinal + 1,
  CASE WHEN v.pending THEN 'direncanakan'::public.status_proker ELSE d.status END,
  CASE WHEN v.pending THEN 0 ELSE d.progress END,
  CASE WHEN v.pending THEN 0 ELSE round(d.progress / 20.0) END,5,d.period_id,
  CASE WHEN v.pending THEN 'menunggu_izin_kabid'::public.status_izin_proker ELSE 'disetujui' END,
  'buat',CASE WHEN v.pending THEN 'pengurus_divisi'::public.peran_pengguna ELSE 'ketua_himakala' END
FROM demo_programs d CROSS JOIN (VALUES (false),(true)) AS v(pending)
WHERE NOT v.pending OR d.slug <> 'bph'
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.anggaran(id,id_proker,rencana,realisasi,keterangan,status_persetujuan)
SELECT ('f19e0000-0000-4000-8000-' || lpad(d.ordinal::text,12,'0'))::uuid,
  p.id, d.ordinal*150000, d.ordinal*85000, '[DEMO] Contoh anggaran ' || d.nama,
  'disetujui'
FROM demo_programs d JOIN public.proker p ON p.slug = 'demo-' || d.slug
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.dokumen(id,judul,kategori,nomor_dokumen,visibilitas,id_periode)
SELECT v.id::uuid,v.judul,'NOTULEN',v.nomor,v.visibilitas::public.visibilitas_dokumen,p.id
FROM (VALUES
  ('f19e0000-0000-4000-8000-000000000021','[DEMO] Notulen publik','DEMO/01','publik'),
  ('f19e0000-0000-4000-8000-000000000022','[DEMO] Notulen internal','DEMO/02','internal')
) v(id,judul,nomor,visibilitas)
CROSS JOIN public.periode p WHERE p.status_aktif
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.berita(slug,judul,ringkasan,isi,penulis,status_terbit)
VALUES ('demo-berita-publik','[DEMO] Agenda HIMAKALA','Contoh berita publik','Teks sintetis.','Medinfo Demo',true),
       ('demo-berita-draf','[DEMO] Draf kegiatan','Contoh draf internal','Teks sintetis.','Medinfo Demo',false)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.aspirasi(id,nomor_pelacakan,kategori,isi,anonim)
VALUES ('f19e0000-0000-4000-8000-000000000031',
  'ASP-' || extract(year FROM current_date)::text || '-' || upper(replace(gen_random_uuid()::text,'-','')),
  'Fasilitas & Kegiatan','[DEMO] Contoh aspirasi anonim untuk divisi Dalam Negeri.',true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pendaftaran(id,id_proker,nama,nrp,prodi,peran_dipilih,kontak,alasan)
SELECT 'f19e0000-0000-4000-8000-000000000041',p.id,f.nama,f.nrp,f.prodi,
  'Peserta',f.email,'[DEMO] Contoh pendaftaran oleh anggota biasa.'
FROM public.proker p CROSS JOIN demo_profiles f WHERE p.slug = 'demo-psdm' AND f.peran = 'anggota'
ON CONFLICT (id) DO NOTHING;

COMMIT;
SELECT format('Seeder selesai. %s akun demo, %s proker publik, %s pengajuan izin.',
  (SELECT count(*) FROM public.pengguna WHERE email LIKE '%@himakala.example.invalid'),
  (SELECT count(*) FROM public.proker WHERE slug LIKE 'demo-%' AND status_izin = 'disetujui'),
  (SELECT count(*) FROM public.proker WHERE slug LIKE 'demo-%' AND status_izin = 'menunggu_izin_kabid'));
