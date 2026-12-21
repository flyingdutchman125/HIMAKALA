BEGIN;

CREATE OR REPLACE FUNCTION public.himakala_is_program_published(program_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.proker p
    LEFT JOIN public.himakala_program_backup b ON b.program_id = p.id
    -- Use the function argument, not the backup table's program_id.
    WHERE p.id = $1 AND (
      p.status_izin = 'disetujui'
      OR (
        p.status_izin = 'menunggu_izin_kabid' AND p.aksi_pengajuan IN ('ubah', 'hapus')
        AND b.published_fields->>'status_izin' = 'disetujui'
        AND b.published_fields->>'id' = p.id::text
      )
    )
  );
$$;

COMMIT;
