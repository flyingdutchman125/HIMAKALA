CREATE OR REPLACE FUNCTION public.himakala_division_staff_candidates()
RETURNS TABLE (id uuid, nama text, nrp text, prodi text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT candidate.id, candidate.nama, candidate.nrp, candidate.prodi
  FROM public.pengguna actor
  JOIN public.pengguna candidate
    ON candidate.id_divisi IS NULL OR candidate.id_divisi = actor.id_divisi
  WHERE actor.auth_user_id = auth.uid()
    AND actor.status_aktif AND actor.peran = 'ketua_divisi' AND actor.id_divisi IS NOT NULL
    AND candidate.peran = 'anggota' AND candidate.status_aktif AND candidate.auth_user_id IS NOT NULL
  ORDER BY candidate.nama, candidate.nrp, candidate.id;
$$;
REVOKE EXECUTE ON FUNCTION public.himakala_division_staff_candidates() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.himakala_division_staff_candidates() TO authenticated;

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
  IF NOT FOUND OR target.id = actor.id
    OR (actor.peran = 'sekretaris' AND (target.peran = 'ketua_himakala' OR target_role = 'ketua_himakala'))
    OR (actor.peran = 'ketua_divisi' AND (
      NOT target.status_aktif OR target.peran <> 'anggota' OR target.auth_user_id IS NULL
      OR (target.id_divisi IS NOT NULL AND target.id_divisi <> actor.id_divisi)
    ))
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
REVOKE EXECUTE ON FUNCTION public.himakala_manage_member(uuid,text,public.peran_pengguna,uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.himakala_manage_member(uuid,text,public.peran_pengguna,uuid,uuid,text,text) TO authenticated;
