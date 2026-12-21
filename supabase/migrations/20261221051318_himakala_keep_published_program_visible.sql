BEGIN;

-- The working row stays in the approval queue. A pending edit or delete
-- exposes only the previously approved snapshot through the public catalog.
CREATE FUNCTION public.himakala_published_programs()
RETURNS SETOF public.proker
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.* FROM public.proker p WHERE p.status_izin = 'disetujui'
  UNION ALL
  SELECT original.*
  FROM public.himakala_program_backup b
  JOIN public.proker p ON p.id = b.program_id
  CROSS JOIN LATERAL jsonb_populate_record(NULL::public.proker, b.published_fields) original
  WHERE p.status_izin = 'menunggu_izin_kabid' AND p.aksi_pengajuan IN ('ubah', 'hapus')
    AND original.id = p.id AND original.status_izin = 'disetujui';
$$;

CREATE FUNCTION public.himakala_is_program_published(program_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.proker p
    LEFT JOIN public.himakala_program_backup b ON b.program_id = p.id
    WHERE p.id = program_id AND (
      p.status_izin = 'disetujui'
      OR (p.status_izin = 'menunggu_izin_kabid' AND p.aksi_pengajuan IN ('ubah', 'hapus')
        AND b.published_fields->>'status_izin' = 'disetujui' AND b.published_fields->>'id' = p.id::text)
    )
  );
$$;

REVOKE EXECUTE ON FUNCTION public.himakala_published_programs(),
  public.himakala_is_program_published(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.himakala_published_programs(),
  public.himakala_is_program_published(uuid) TO anon, authenticated;

DROP POLICY published_budgets ON public.anggaran;
CREATE POLICY published_budgets ON public.anggaran FOR SELECT USING (
  status_persetujuan = 'disetujui' AND public.himakala_is_program_published(id_proker)
);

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
    OR NOT public.himakala_is_program_published(program_id)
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
  FROM public.himakala_published_programs() p JOIN public.pendaftaran r ON r.id_proker = p.id
  GROUP BY p.id;
$$;

COMMIT;
