CREATE TABLE public.himakala_web_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  nama_portal text NOT NULL DEFAULT 'HIMAKALA' CHECK (char_length(btrim(nama_portal)) BETWEEN 1 AND 60),
  pengumuman text NOT NULL DEFAULT '' CHECK (char_length(pengumuman) <= 300)
);
ALTER TABLE public.himakala_web_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.himakala_web_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.himakala_web_settings TO anon, authenticated;
CREATE POLICY read_web_settings ON public.himakala_web_settings FOR SELECT TO anon, authenticated USING (true);
INSERT INTO public.himakala_web_settings DEFAULT VALUES;

-- Admin Web hanya memiliki akses teknis dan akses publik pada konten organisasi.
ALTER POLICY visible_documents ON public.dokumen USING (
  visibilitas = 'publik' OR (SELECT public.current_user_role()) NOT IN ('anggota', 'admin_web')
);
ALTER POLICY own_or_managed_profile ON public.pengguna USING (
  auth_user_id = (SELECT auth.uid())
  OR (peran <> 'admin_web' AND (SELECT public.current_user_role()) IN ('ketua_himakala', 'sekretaris'))
);
CREATE POLICY web_admin_audit_log ON public.log_aktivitas FOR SELECT TO authenticated USING (
  (SELECT public.current_user_role()) = 'admin_web'
  AND peran_pengguna = 'admin_web' AND aksi IN ('ANGKAT_KETUA', 'UBAH_PENGATURAN_WEB')
);

CREATE FUNCTION public.himakala_update_web_settings(portal_name text, announcement text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor public.pengguna;
BEGIN
  SELECT * INTO actor FROM public.pengguna WHERE auth_user_id = auth.uid() AND status_aktif AND peran = 'admin_web';
  IF NOT FOUND THEN RAISE EXCEPTION 'Akses Admin Web diperlukan' USING ERRCODE = '42501'; END IF;
  IF portal_name IS NULL OR char_length(btrim(portal_name)) NOT BETWEEN 1 AND 60
     OR announcement IS NULL OR char_length(btrim(announcement)) > 300
  THEN RAISE EXCEPTION 'Pengaturan web tidak valid' USING ERRCODE = '22023'; END IF;

  UPDATE public.himakala_web_settings SET nama_portal = btrim(portal_name), pengumuman = btrim(announcement)
    WHERE id AND (nama_portal, pengumuman) IS DISTINCT FROM (btrim(portal_name), btrim(announcement));
  IF FOUND THEN
    INSERT INTO public.log_aktivitas(id_pengguna, nama_pengguna, peran_pengguna, aksi, objek)
    VALUES (actor.id, actor.nama, actor.peran, 'UBAH_PENGATURAN_WEB', 'Nama portal dan pengumuman publik');
  END IF;
END;
$$;

CREATE FUNCTION public.himakala_chair_candidates()
RETURNS TABLE (id uuid, nama text, nrp text, peran public.peran_pengguna)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id, p.nama, p.nrp, p.peran
  FROM public.pengguna p JOIN auth.users a ON a.id = p.auth_user_id
  WHERE (SELECT public.current_user_role()) = 'admin_web'
    AND p.status_aktif AND a.email_confirmed_at IS NOT NULL
    AND p.prodi IN ('Teknik Informatika', 'Multimedia Broadcasting')
    AND p.peran NOT IN ('admin_web', 'ketua_himakala')
  ORDER BY p.nama, p.nrp, p.id;
$$;

CREATE FUNCTION public.himakala_appoint_chair(target_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor public.pengguna;
DECLARE target public.pengguna;
DECLARE bph_id uuid;
DECLARE active_period_id uuid;
DECLARE previous_chairs text;
BEGIN
  SELECT * INTO actor FROM public.pengguna WHERE auth_user_id = auth.uid() AND status_aktif AND peran = 'admin_web';
  IF NOT FOUND THEN RAISE EXCEPTION 'Akses Admin Web diperlukan' USING ERRCODE = '42501'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(14227, 1);

  SELECT p.* INTO target FROM public.pengguna p JOIN auth.users a ON a.id = p.auth_user_id
    WHERE p.id = target_id AND p.status_aktif AND a.email_confirmed_at IS NOT NULL
      AND p.prodi IN ('Teknik Informatika', 'Multimedia Broadcasting')
      AND p.peran NOT IN ('admin_web', 'ketua_himakala') FOR UPDATE OF p;
  IF NOT FOUND THEN RAISE EXCEPTION 'Calon Ketua tidak memenuhi syarat' USING ERRCODE = '22023'; END IF;

  SELECT id INTO bph_id FROM public.divisi WHERE slug = 'bph';
  SELECT id INTO active_period_id FROM public.periode WHERE status_aktif;
  IF bph_id IS NULL OR active_period_id IS NULL OR (SELECT count(*) FROM public.periode WHERE status_aktif) <> 1
  THEN RAISE EXCEPTION 'Diperlukan BPH dan satu periode aktif' USING ERRCODE = '22023'; END IF;

  SELECT string_agg(format('%s (%s)', p.nama, p.id), ', ' ORDER BY p.id) INTO previous_chairs
    FROM public.pengguna p WHERE p.peran = 'ketua_himakala';
  DELETE FROM public.pengurus o USING public.pengguna p
    WHERE o.id_pengguna = p.id AND o.id_periode = active_period_id AND p.peran = 'ketua_himakala';
  UPDATE public.pengguna SET peran = 'anggota', id_divisi = NULL WHERE peran = 'ketua_himakala';
  UPDATE public.pengguna SET peran = 'ketua_himakala', id_divisi = bph_id WHERE id = target_id;
  INSERT INTO public.pengurus(id_pengguna, nama, jabatan, prodi, id_divisi, id_periode)
    VALUES (target_id, target.nama, 'Ketua HIMAKALA', target.prodi, bph_id, active_period_id)
    ON CONFLICT (id_pengguna,id_periode) WHERE id_pengguna IS NOT NULL DO UPDATE
      SET nama = excluded.nama, jabatan = excluded.jabatan, prodi = excluded.prodi,
          id_divisi = excluded.id_divisi, status_verifikasi = true;

  INSERT INTO public.log_aktivitas(id_pengguna, nama_pengguna, peran_pengguna, aksi, objek)
    VALUES (actor.id, actor.nama, actor.peran, 'ANGKAT_KETUA', format(
      '%s menjadi Ketua HIMAKALA (%s). Ketua sebelumnya: %s. Periode: %s.',
      target.nama, target.id, coalesce(previous_chairs, 'belum ada'), active_period_id));
END;
$$;

REVOKE EXECUTE ON FUNCTION public.himakala_update_web_settings(text,text), public.himakala_chair_candidates(),
  public.himakala_appoint_chair(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.himakala_update_web_settings(text,text), public.himakala_chair_candidates(),
  public.himakala_appoint_chair(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.himakala_manage_member(target_id uuid, action text, target_role public.peran_pengguna DEFAULT NULL,
  division_id uuid DEFAULT NULL, period_id uuid DEFAULT NULL, job_title text DEFAULT NULL,
  study_program text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor public.pengguna;
DECLARE target public.pengguna;
DECLARE division_slug text;
BEGIN
  SELECT * INTO actor FROM public.pengguna WHERE auth_user_id = auth.uid() AND status_aktif;
  IF actor.peran IS NULL OR actor.peran NOT IN ('ketua_himakala', 'sekretaris', 'ketua_divisi') THEN
    RAISE EXCEPTION 'Akses pengurus ditolak' USING ERRCODE = '42501';
  END IF;
  IF action = 'angkat' AND target_role IN ('ketua_himakala', 'admin_web') THEN
    RAISE EXCEPTION 'Jabatan ini tidak dapat ditetapkan melalui pengelolaan anggota' USING ERRCODE = '42501';
  END IF;
  IF actor.peran = 'ketua_divisi' AND (
    action IS DISTINCT FROM 'angkat' OR target_role IS DISTINCT FROM 'pengurus_divisi'
    OR actor.id_divisi IS NULL OR division_id IS DISTINCT FROM actor.id_divisi
    OR NOT EXISTS (SELECT 1 FROM public.periode p WHERE p.id = period_id AND p.status_aktif)
  ) THEN
    RAISE EXCEPTION 'Ketua divisi hanya dapat mengangkat staf di divisinya pada periode aktif' USING ERRCODE = '42501';
  END IF;
  IF actor.peran = 'sekretaris' AND action = 'angkat' AND target_role IN ('ketua_divisi', 'pengurus_divisi') THEN
    RAISE EXCEPTION 'Pengangkatan divisi harus dilakukan oleh ketua yang berwenang' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO target FROM public.pengguna WHERE id = target_id FOR UPDATE;
  IF NOT FOUND OR target.id = actor.id OR target.peran IN ('ketua_himakala', 'admin_web')
    OR (actor.peran = 'ketua_divisi' AND (
      NOT target.status_aktif OR target.peran <> 'anggota' OR target.auth_user_id IS NULL
      OR (target.id_divisi IS NOT NULL AND target.id_divisi <> actor.id_divisi)
    ))
  THEN RAISE EXCEPTION 'Peran ini tidak dapat diubah melalui akun Anda' USING ERRCODE = '42501'; END IF;

  CASE action
    WHEN 'angkat' THEN
      SELECT slug INTO STRICT division_slug FROM public.divisi WHERE id = division_id;
      IF NOT target.status_aktif OR target_role IS NULL OR target_role = 'anggota'
        OR (target_role IN ('sekretaris','bendahara') AND division_slug <> 'bph')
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
REVOKE EXECUTE ON FUNCTION public.himakala_manage_member(uuid,text,public.peran_pengguna,uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.himakala_manage_member(uuid,text,public.peran_pengguna,uuid,uuid,text,text) TO authenticated;
