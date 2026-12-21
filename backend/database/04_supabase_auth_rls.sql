BEGIN;

ALTER TABLE public.periode ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.divisi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pengguna ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pengurus ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proker ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anggaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.berita ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dokumen ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.galeri ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aspirasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pendaftaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.log_aktivitas ENABLE ROW LEVEL SECURITY;

-- Preserve application IDs and foreign keys. Link an existing account only
-- after an administrator has verified its identity in Supabase Auth.
ALTER TABLE public.pengguna ADD COLUMN IF NOT EXISTS auth_user_id uuid UNIQUE
  REFERENCES auth.users(id) ON DELETE SET NULL;

-- For a legacy cutover, provide an explicitly verified roster in this session
-- before running the migration. A matching email alone never assigns a role.
DO $$
DECLARE
  approved jsonb := coalesce(nullif(current_setting('himakala.verified_auth_links', true), ''), '[]')::jsonb;
  expected_links integer;
  applied_links integer;
  missing_officers integer;
BEGIN
  expected_links := jsonb_array_length(approved);
  WITH links AS (
    SELECT * FROM jsonb_to_recordset(approved) AS entry(
      profil_id uuid, auth_id uuid, peran public.peran_pengguna, divisi text
    )
  )
  UPDATE public.pengguna p
  SET auth_user_id = u.id, email = lower(u.email)
  FROM links l
  JOIN auth.users u ON u.id = l.auth_id AND u.email_confirmed_at IS NOT NULL
  LEFT JOIN public.divisi d ON d.slug = l.divisi
  WHERE p.id = l.profil_id AND p.peran = l.peran
    AND (l.divisi IS NULL OR d.id IS NOT NULL)
    AND p.id_divisi IS NOT DISTINCT FROM d.id
    AND (p.auth_user_id IS NULL OR p.auth_user_id = u.id)
    AND u.email IS NOT NULL;

  GET DIAGNOSTICS applied_links = ROW_COUNT;
  IF applied_links <> expected_links THEN
    RAISE EXCEPTION 'Penautan dibatalkan: % dari % entri cocok dengan profil, peran, divisi dan Auth terkonfirmasi.',
      applied_links, expected_links;
  END IF;

  SELECT count(*) INTO missing_officers
  FROM public.pengguna p
  LEFT JOIN auth.users u ON u.id = p.auth_user_id
    AND u.email_confirmed_at IS NOT NULL AND lower(u.email) = lower(p.email)
  WHERE p.peran <> 'anggota' AND p.status_aktif AND u.id IS NULL;

  IF missing_officers > 0 THEN
    RAISE EXCEPTION 'Migrasi dibatalkan: % pengurus aktif belum punya akun Auth terkonfirmasi dan tertaut.', missing_officers;
  END IF;
END;
$$;

ALTER TABLE public.pengguna ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE public.pengguna DROP CONSTRAINT IF EXISTS pengguna_id_fkey;
ALTER TABLE public.pengguna DROP COLUMN IF EXISTS password;
ALTER TABLE public.pengguna ADD COLUMN IF NOT EXISTS nrp text UNIQUE;
ALTER TABLE public.pengguna ADD COLUMN IF NOT EXISTS no_wa text;
ALTER TABLE public.pengguna ADD COLUMN IF NOT EXISTS prodi text
  CHECK (prodi IN ('Teknik Informatika', 'Multimedia Broadcasting'));
ALTER TABLE public.pengurus ADD COLUMN IF NOT EXISTS id_pengguna uuid
  REFERENCES public.pengguna(id) ON DELETE CASCADE;
DROP TRIGGER IF EXISTS trg_validasi_pengurus_anggota_aktif ON public.pengurus;
CREATE UNIQUE INDEX IF NOT EXISTS pengurus_anggota_periode
  ON public.pengurus(id_pengguna, id_periode) WHERE id_pengguna IS NOT NULL;

-- Remove policies from both historical setup paths before installing the matrix.
DO $$
DECLARE policy_row record;
BEGIN
  FOR policy_row IN
    SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename IN
      ('periode','divisi','pengguna','pengurus','proker','anggaran','berita',
       'dokumen','galeri','aspirasi','pendaftaran','log_aktivitas')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', policy_row.policyname, policy_row.tablename);
  END LOOP;
END;
$$;

REVOKE ALL ON public.periode, public.divisi, public.pengguna, public.pengurus,
  public.proker, public.anggaran, public.berita, public.dokumen, public.galeri,
  public.aspirasi, public.pendaftaran, public.log_aktivitas FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.periode, public.divisi, public.pengurus, public.proker,
  public.anggaran, public.berita, public.dokumen, public.galeri TO anon, authenticated;
GRANT SELECT ON public.pengguna, public.aspirasi, public.pendaftaran,
  public.log_aktivitas TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.periode, public.divisi, public.proker,
  public.anggaran, public.berita, public.dokumen, public.galeri TO authenticated;
GRANT UPDATE (status, tanggapan, tanggal_respon), DELETE ON public.aspirasi TO authenticated;
GRANT SELECT ON public.pengguna TO service_role;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.peran_pengguna LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT peran FROM public.pengguna WHERE auth_user_id = auth.uid() AND status_aktif;
$$;
CREATE OR REPLACE FUNCTION public.current_user_division()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT id_divisi FROM public.pengguna WHERE auth_user_id = auth.uid() AND status_aktif;
$$;
CREATE OR REPLACE FUNCTION public.himakala_in_division(division_slug text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(public.current_user_role() IN ('ketua_divisi', 'pengurus_divisi')
    AND public.current_user_division() = (SELECT id FROM public.divisi WHERE slug = division_slug), false);
$$;
REVOKE EXECUTE ON FUNCTION public.current_user_role(), public.current_user_division(),
  public.himakala_in_division(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_role(), public.current_user_division(),
  public.himakala_in_division(text) TO anon, authenticated;

CREATE POLICY published_periods ON public.periode FOR SELECT USING (true);
CREATE POLICY published_divisions ON public.divisi FOR SELECT USING (true);
CREATE POLICY verified_officers ON public.pengurus FOR SELECT USING (status_verifikasi);
CREATE POLICY chair_periods ON public.periode FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) = 'ketua_himakala');
CREATE POLICY chair_divisions ON public.divisi FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) = 'ketua_himakala');
CREATE POLICY own_or_managed_profile ON public.pengguna FOR SELECT TO authenticated
  USING (auth_user_id = (SELECT auth.uid())
    OR (SELECT public.current_user_role()) IN ('ketua_himakala', 'sekretaris'));
CREATE POLICY chair_audit_log ON public.log_aktivitas FOR SELECT TO authenticated
  USING ((SELECT public.current_user_role()) = 'ketua_himakala');

CREATE POLICY visible_programs ON public.proker FOR SELECT USING (
  status_izin = 'disetujui'
  OR (SELECT public.current_user_role()) IN ('ketua_himakala', 'sekretaris', 'bendahara')
  OR ((SELECT public.current_user_role()) IN ('ketua_divisi', 'pengurus_divisi')
    AND id_divisi = (SELECT public.current_user_division()))
);
CREATE POLICY direct_program_insert ON public.proker FOR INSERT TO authenticated WITH CHECK (
  status_izin = 'disetujui' AND (
    (SELECT public.current_user_role()) IN ('ketua_himakala', 'sekretaris', 'bendahara')
    OR ((SELECT public.current_user_role()) = 'ketua_divisi' AND id_divisi = (SELECT public.current_user_division()))
  )
);
CREATE POLICY direct_program_update ON public.proker FOR UPDATE TO authenticated USING (
  status_izin = 'disetujui' AND (
    (SELECT public.current_user_role()) IN ('ketua_himakala', 'sekretaris', 'bendahara')
    OR ((SELECT public.current_user_role()) = 'ketua_divisi' AND id_divisi = (SELECT public.current_user_division()))
  )
);
CREATE POLICY direct_program_delete ON public.proker FOR DELETE TO authenticated USING (
  status_izin = 'disetujui' AND (
    (SELECT public.current_user_role()) IN ('ketua_himakala', 'sekretaris', 'bendahara')
    OR ((SELECT public.current_user_role()) = 'ketua_divisi' AND id_divisi = (SELECT public.current_user_division()))
  )
);
CREATE POLICY staff_submits_new_program ON public.proker FOR INSERT TO authenticated WITH CHECK (
  (SELECT public.current_user_role()) = 'pengurus_divisi'
  AND id_divisi = (SELECT public.current_user_division())
  AND status_izin = 'menunggu_izin_kabid' AND aksi_pengajuan = 'buat'
);

CREATE POLICY published_budgets ON public.anggaran FOR SELECT USING (
  status_persetujuan = 'disetujui' AND EXISTS (
    SELECT 1 FROM public.proker WHERE id = id_proker AND status_izin = 'disetujui'
  )
);
CREATE POLICY finance_management ON public.anggaran FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('ketua_himakala', 'bendahara'));
CREATE POLICY visible_documents ON public.dokumen FOR SELECT USING (
  visibilitas = 'publik' OR (SELECT public.current_user_role()) <> 'anggota'
);
CREATE POLICY document_management ON public.dokumen FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) IN ('ketua_himakala', 'sekretaris'));
CREATE POLICY published_news ON public.berita FOR SELECT USING (status_terbit);
CREATE POLICY media_news ON public.berita FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) = 'ketua_himakala' OR (SELECT public.himakala_in_division('medinfo')));
CREATE POLICY published_gallery ON public.galeri FOR SELECT USING (true);
CREATE POLICY media_gallery ON public.galeri FOR ALL TO authenticated
  USING ((SELECT public.current_user_role()) = 'ketua_himakala' OR (SELECT public.himakala_in_division('medinfo')));
CREATE POLICY aspiration_moderators ON public.aspirasi FOR SELECT TO authenticated
  USING ((SELECT public.current_user_role()) = 'ketua_himakala' OR (SELECT public.himakala_in_division('dalam-negeri')));
CREATE POLICY aspiration_responses ON public.aspirasi FOR UPDATE TO authenticated
  USING ((SELECT public.current_user_role()) = 'ketua_himakala' OR (SELECT public.himakala_in_division('dalam-negeri')));
CREATE POLICY aspiration_removal ON public.aspirasi FOR DELETE TO authenticated
  USING ((SELECT public.current_user_role()) = 'ketua_himakala' OR (SELECT public.himakala_in_division('dalam-negeri')));
CREATE POLICY registration_managers ON public.pendaftaran FOR SELECT TO authenticated USING (
  (SELECT public.current_user_role()) = 'ketua_himakala' OR (SELECT public.himakala_in_division('psdm'))
  OR ((SELECT public.current_user_role()) IN ('ketua_divisi', 'pengurus_divisi')
    AND EXISTS (SELECT 1 FROM public.proker p
      WHERE p.id = id_proker AND p.id_divisi = (SELECT public.current_user_division())))
);

CREATE OR REPLACE FUNCTION public.fn_catat_log_aktivitas()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor public.pengguna;
BEGIN
  SELECT * INTO actor FROM public.pengguna WHERE auth_user_id = auth.uid();
  INSERT INTO public.log_aktivitas(id_pengguna, nama_pengguna, peran_pengguna, aksi, objek)
  VALUES (actor.id, coalesce(actor.nama, 'Sistem'), coalesce(actor.peran, 'anggota'), TG_OP, TG_TABLE_NAME);
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.fn_catat_log_aktivitas() FROM PUBLIC, anon, authenticated;

-- The Auth trigger accepts profile fields only. Role and division are set locally.
CREATE OR REPLACE FUNCTION public.himakala_create_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE profile jsonb := NEW.raw_user_meta_data->'himakala_profile';
DECLARE full_name text := btrim(profile->>'nama');
DECLARE profile_nrp text := profile->>'nrp';
DECLARE phone text := profile->>'no_wa';
DECLARE study_program text := profile->>'prodi';
BEGIN
  IF profile IS NULL THEN RETURN NEW; END IF;
  IF NEW.email IS NULL OR NEW.email !~* '^[a-z0-9._%+-]+@([a-z0-9-]+\.)?student\.pens\.ac\.id$'
    OR full_name IS NULL OR length(full_name) NOT BETWEEN 2 AND 120
    OR profile_nrp IS NULL OR profile_nrp !~ '^[0-9]{8,14}$'
    OR phone IS NULL OR phone !~ '^(0|\+62|62)8[0-9]{8,13}$'
    OR study_program IS NULL OR study_program NOT IN ('Teknik Informatika', 'Multimedia Broadcasting')
  THEN RAISE EXCEPTION 'Profil registrasi tidak valid' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.pengguna(auth_user_id, nama, email, nrp, no_wa, prodi, peran)
  VALUES (NEW.id, full_name, lower(NEW.email), profile_nrp, phone, study_program, 'anggota');
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.himakala_create_profile() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS himakala_profile_on_signup ON auth.users;
CREATE TRIGGER himakala_profile_on_signup AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.himakala_create_profile();

CREATE OR REPLACE FUNCTION public.himakala_manage_member(target_id uuid, action text, target_role public.peran_pengguna DEFAULT NULL,
  division_id uuid DEFAULT NULL, period_id uuid DEFAULT NULL, job_title text DEFAULT NULL,
  study_program text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor_role public.peran_pengguna := public.current_user_role();
DECLARE target public.pengguna;
DECLARE division_slug text;
BEGIN
  IF actor_role IS NULL OR actor_role NOT IN ('ketua_himakala', 'sekretaris') THEN
    RAISE EXCEPTION 'Akses pengurus ditolak' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO STRICT target FROM public.pengguna WHERE id = target_id FOR UPDATE;
  IF target.auth_user_id IS NOT DISTINCT FROM auth.uid()
    OR (actor_role = 'sekretaris' AND (target.peran = 'ketua_himakala' OR target_role = 'ketua_himakala'))
  THEN RAISE EXCEPTION 'Peran ini tidak dapat diubah melalui akun Anda' USING ERRCODE = '42501'; END IF;

  CASE action
    WHEN 'angkat' THEN
      SELECT slug INTO STRICT division_slug FROM public.divisi WHERE id = division_id;
      IF NOT target.status_aktif OR target_role IS NULL OR target_role = 'anggota'
        OR (target_role IN ('ketua_himakala','sekretaris','bendahara') AND division_slug <> 'bph')
        OR job_title IS NULL OR length(btrim(job_title)) NOT BETWEEN 1 AND 120
      THEN RAISE EXCEPTION 'Data pengangkatan tidak valid' USING ERRCODE = '22023'; END IF;
      UPDATE public.pengguna SET peran = target_role, id_divisi = division_id, prodi = study_program
        WHERE id = target_id;
      INSERT INTO public.pengurus(id_pengguna,nama,jabatan,prodi,id_divisi,id_periode)
        VALUES (target_id,target.nama,btrim(job_title),study_program,division_id,period_id)
        ON CONFLICT (id_pengguna,id_periode) WHERE id_pengguna IS NOT NULL DO UPDATE
          SET jabatan = excluded.jabatan, prodi = excluded.prodi, id_divisi = excluded.id_divisi;
    WHEN 'berhentikan' THEN
      DELETE FROM public.pengurus WHERE id_pengguna = target_id AND id_periode = period_id;
      IF period_id IN (SELECT id FROM public.periode WHERE status_aktif) THEN
        UPDATE public.pengguna SET peran = 'anggota', id_divisi = NULL WHERE id = target_id;
      END IF;
    WHEN 'nonaktif' THEN
      DELETE FROM public.pengurus WHERE id_pengguna = target_id
        AND id_periode IN (SELECT id FROM public.periode WHERE status_aktif);
      UPDATE public.pengguna SET status_aktif = false, peran = 'anggota', id_divisi = NULL WHERE id = target_id;
    WHEN 'aktif' THEN
      UPDATE public.pengguna SET status_aktif = true WHERE id = target_id;
    WHEN 'hapus' THEN
      DELETE FROM public.pengguna WHERE id = target_id;
      DELETE FROM auth.users WHERE id = target.auth_user_id;
    ELSE RAISE EXCEPTION 'Aksi tidak valid' USING ERRCODE = '22023';
  END CASE;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.himakala_manage_member(uuid,text,public.peran_pengguna,uuid,uuid,text,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.himakala_manage_member(uuid,text,public.peran_pengguna,uuid,uuid,text,text)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.himakala_remove_officer(officer_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE officer public.pengurus;
BEGIN
  IF NOT coalesce(public.current_user_role() IN ('sekretaris', 'ketua_himakala'), false) THEN
    RAISE EXCEPTION 'Akses pengurus ditolak' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO STRICT officer FROM public.pengurus WHERE id = officer_id;
  IF officer.id_pengguna IS NULL THEN
    DELETE FROM public.pengurus WHERE id = officer_id AND id_pengguna IS NULL;
  ELSE
    PERFORM public.himakala_manage_member(officer.id_pengguna, 'berhentikan', period_id => officer.id_periode);
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.himakala_remove_officer(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.himakala_remove_officer(uuid) TO authenticated;

-- The UUID-derived capability is generated by the server. Historical codes
-- remain visible to moderators but their four-character suffix is not public.
ALTER TABLE public.aspirasi DROP CONSTRAINT IF EXISTS aspirasi_nomor_pelacakan_check;
ALTER TABLE public.aspirasi ADD CONSTRAINT aspirasi_nomor_pelacakan_check
  CHECK (nomor_pelacakan ~ '^ASP-[0-9]{4}-([A-Z0-9]{4}|[0-9A-F]{32})$');
UPDATE public.aspirasi SET nama_pengirim = NULL, kontak_opsional = NULL
  WHERE anonim AND (nama_pengirim IS NOT NULL OR kontak_opsional IS NOT NULL);
ALTER TABLE public.aspirasi DROP CONSTRAINT IF EXISTS aspirasi_anonim_tanpa_identitas;
ALTER TABLE public.aspirasi ADD CONSTRAINT aspirasi_anonim_tanpa_identitas
  CHECK (NOT anonim OR (nama_pengirim IS NULL AND kontak_opsional IS NULL));

CREATE OR REPLACE FUNCTION public.himakala_submit_aspiration(submission_id uuid, category text, message text,
  anonymous boolean, sender_name text DEFAULT NULL, contact text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE code text;
DECLARE submitted_aspiration public.aspirasi;
BEGIN
  IF submission_id IS NULL OR anonymous IS NULL OR category IS NULL OR message IS NULL
    OR category NOT IN ('Akademik & Organisasi','Transparansi Keuangan','Fasilitas & Kegiatan')
    OR length(btrim(message)) NOT BETWEEN 15 AND 3000
    OR length(sender_name) > 120 OR length(contact) > 160
  THEN RAISE EXCEPTION 'Aspirasi tidak valid' USING ERRCODE = '22023'; END IF;
  code := 'ASP-' || extract(year FROM current_date)::text || '-' ||
    upper(replace(gen_random_uuid()::text,'-',''));
  INSERT INTO public.aspirasi(id,nomor_pelacakan,kategori,isi,anonim,nama_pengirim,kontak_opsional)
  VALUES (submission_id,code,category,btrim(message),anonymous,
    CASE WHEN NOT anonymous THEN nullif(btrim(sender_name),'') END,
    CASE WHEN NOT anonymous THEN nullif(btrim(contact),'') END)
  ON CONFLICT (id) DO NOTHING;
  SELECT * INTO submitted_aspiration FROM public.aspirasi WHERE id = submission_id
    AND kategori = category AND isi = btrim(message) AND anonim = anonymous
    AND nama_pengirim IS NOT DISTINCT FROM CASE WHEN NOT anonymous THEN nullif(btrim(sender_name),'') END
    AND kontak_opsional IS NOT DISTINCT FROM CASE WHEN NOT anonymous THEN nullif(btrim(contact),'') END;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pengiriman tidak dapat dikonfirmasi' USING ERRCODE = '23505'; END IF;
  RETURN jsonb_build_object('id', submitted_aspiration.id, 'nomor_pelacakan', submitted_aspiration.nomor_pelacakan,
    'status', submitted_aspiration.status, 'tanggal_kirim', submitted_aspiration.tanggal_kirim);
END;
$$;
CREATE OR REPLACE FUNCTION public.himakala_track_aspiration(tracking_code text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('nomor_pelacakan',nomor_pelacakan,'status',status,
    'tanggal_kirim',tanggal_kirim,'tanggapan',tanggapan)
  FROM public.aspirasi WHERE nomor_pelacakan = upper(btrim(tracking_code))
    AND upper(btrim(tracking_code)) ~ '^ASP-[0-9]{4}-[0-9A-F]{32}$';
$$;
REVOKE EXECUTE ON FUNCTION public.himakala_submit_aspiration(uuid,text,text,boolean,text,text),
  public.himakala_track_aspiration(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.himakala_submit_aspiration(uuid,text,text,boolean,text,text),
  public.himakala_track_aspiration(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.himakala_register_event(submission_id uuid, program_id uuid, full_name text,
  student_number text, study_program text, participation text, phone text, reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF submission_id IS NULL OR full_name IS NULL OR length(btrim(full_name)) NOT BETWEEN 2 AND 120
    OR student_number IS NULL OR student_number !~ '^[0-9]{8,14}$'
    OR phone IS NULL OR length(btrim(phone)) NOT BETWEEN 6 AND 120
    OR reason IS NULL OR length(reason) > 1000
    OR NOT EXISTS (SELECT 1 FROM public.proker WHERE id = program_id AND status_izin = 'disetujui')
  THEN RAISE EXCEPTION 'Pendaftaran tidak valid' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.pendaftaran(id,id_proker,nama,nrp,prodi,peran_dipilih,kontak,alasan)
  VALUES (submission_id,program_id,full_name,student_number,study_program,participation,phone,reason)
  ON CONFLICT (id) DO NOTHING;
  IF EXISTS (SELECT 1 FROM public.pendaftaran WHERE id = submission_id AND id_proker = program_id
    AND nama = full_name AND nrp = student_number AND prodi = study_program
    AND peran_dipilih = participation AND kontak = phone AND alasan = reason)
  THEN RETURN submission_id; END IF;
  RAISE EXCEPTION 'Pendaftaran tidak dapat dikonfirmasi' USING ERRCODE = '23505';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.himakala_register_event(uuid,uuid,text,text,text,text,text,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.himakala_register_event(uuid,uuid,text,text,text,text,text,text)
  TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.himakala_event_counts()
RETURNS TABLE(id_proker uuid, total bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id, count(r.id)
  FROM public.proker p JOIN public.pendaftaran r ON r.id_proker = p.id
  WHERE p.status_izin = 'disetujui' GROUP BY p.id;
$$;
REVOKE EXECUTE ON FUNCTION public.himakala_event_counts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.himakala_event_counts() TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.himakala_program_backup (
  program_id uuid PRIMARY KEY REFERENCES public.proker(id) ON DELETE CASCADE,
  published_fields jsonb NOT NULL
);
ALTER TABLE public.himakala_program_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.himakala_program_backup FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.himakala_submit_program_change(program_id uuid, operation public.jenis_aksi_proker,
  title text DEFAULT NULL, description text DEFAULT NULL, person_in_charge text DEFAULT NULL,
  progress_status public.status_proker DEFAULT NULL, progress_percent integer DEFAULT NULL)
RETURNS public.proker LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor public.pengguna;
DECLARE program public.proker;
BEGIN
  SELECT * INTO actor FROM public.pengguna WHERE auth_user_id = auth.uid() AND status_aktif;
  IF actor.peran IS DISTINCT FROM 'pengurus_divisi' THEN
    RAISE EXCEPTION 'Akses pengurus ditolak' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO STRICT program FROM public.proker WHERE id = program_id FOR UPDATE;
  IF program.id_divisi IS DISTINCT FROM actor.id_divisi OR program.status_izin <> 'disetujui'
    OR operation IS NULL OR operation NOT IN ('ubah','hapus')
  THEN RAISE EXCEPTION 'Pengajuan ini tidak diizinkan' USING ERRCODE = '42501'; END IF;
  IF operation = 'ubah' AND (title IS NULL OR btrim(title) = '' OR description IS NULL
    OR person_in_charge IS NULL OR btrim(person_in_charge) = ''
    OR progress_status IS NULL OR progress_percent IS NULL OR progress_percent NOT BETWEEN 0 AND 100)
  THEN RAISE EXCEPTION 'Data proker tidak lengkap' USING ERRCODE = '22023'; END IF;

  INSERT INTO public.himakala_program_backup VALUES (program_id, to_jsonb(program));
  UPDATE public.proker SET
    judul = CASE WHEN operation = 'ubah' THEN btrim(title) ELSE judul END,
    deskripsi = CASE WHEN operation = 'ubah' THEN btrim(description) ELSE deskripsi END,
    pic = CASE WHEN operation = 'ubah' THEN btrim(person_in_charge) ELSE pic END,
    status = CASE WHEN operation = 'ubah' THEN progress_status ELSE status END,
    progres = CASE WHEN operation = 'ubah' THEN progress_percent ELSE progres END,
    tahap_selesai = CASE WHEN operation = 'ubah' THEN round(progress_percent * total_tahap / 100.0) ELSE tahap_selesai END,
    status_izin = 'menunggu_izin_kabid', aksi_pengajuan = operation,
    pengusul_nama = actor.nama, pengusul_peran = actor.peran
  WHERE id = program_id RETURNING * INTO program;
  RETURN program;
END;
$$;

CREATE OR REPLACE FUNCTION public.himakala_decide_program(program_id uuid, approve boolean)
RETURNS public.proker LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor_role public.peran_pengguna := public.current_user_role();
DECLARE program public.proker;
DECLARE previous_program public.proker;
BEGIN
  SELECT * INTO STRICT program FROM public.proker WHERE id = program_id FOR UPDATE;
  IF approve IS NULL OR program.status_izin <> 'menunggu_izin_kabid' OR actor_role IS NULL
    OR (actor_role <> 'ketua_himakala' AND (actor_role <> 'ketua_divisi'
      OR program.id_divisi IS DISTINCT FROM public.current_user_division()))
  THEN RAISE EXCEPTION 'Keputusan ini tidak diizinkan' USING ERRCODE = '42501'; END IF;

  IF (approve AND program.aksi_pengajuan = 'hapus') OR (NOT approve AND program.aksi_pengajuan = 'buat') THEN
    DELETE FROM public.proker WHERE id = program_id;
    RETURN NULL;
  END IF;

  IF NOT approve AND program.aksi_pengajuan = 'ubah' THEN
    SELECT (jsonb_populate_record(NULL::public.proker, published_fields)).* INTO previous_program
      FROM public.himakala_program_backup WHERE himakala_program_backup.program_id = himakala_decide_program.program_id;
    IF NOT FOUND THEN
      -- Legacy pending edits have no previous version. Keep them unpublished.
      UPDATE public.proker SET status_izin = 'ditolak' WHERE id = program_id RETURNING * INTO program;
      RETURN program;
    END IF;
    UPDATE public.proker SET judul = previous_program.judul, deskripsi = previous_program.deskripsi,
      pic = previous_program.pic, status = previous_program.status, progres = previous_program.progres,
      tahap_selesai = previous_program.tahap_selesai, status_izin = 'disetujui',
      aksi_pengajuan = previous_program.aksi_pengajuan, pengusul_nama = previous_program.pengusul_nama,
      pengusul_peran = previous_program.pengusul_peran WHERE id = program_id RETURNING * INTO program;
  ELSE
    UPDATE public.proker SET status_izin = 'disetujui', terakhir_diperbarui = current_date
      WHERE id = program_id RETURNING * INTO program;
  END IF;
  DELETE FROM public.himakala_program_backup b WHERE b.program_id = himakala_decide_program.program_id;
  RETURN program;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.himakala_submit_program_change(uuid,public.jenis_aksi_proker,text,text,text,public.status_proker,integer),
  public.himakala_decide_program(uuid,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.himakala_submit_program_change(uuid,public.jenis_aksi_proker,text,text,text,public.status_proker,integer),
  public.himakala_decide_program(uuid,boolean) TO authenticated;

COMMIT;
