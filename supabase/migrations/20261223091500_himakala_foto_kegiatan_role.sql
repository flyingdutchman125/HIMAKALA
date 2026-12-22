-- Unggah/ubah/hapus foto berita & galeri hanya untuk Ketua HIMAKALA
-- dan pengurus Divisi Media & Informasi (medinfo), selaras dengan RLS
-- pada tabel public.berita dan public.galeri.

DROP POLICY IF EXISTS "foto_kegiatan_insert_own" ON storage.objects;
CREATE POLICY "foto_kegiatan_insert_media" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'foto-kegiatan'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND (
      (SELECT public.current_user_role()) = 'ketua_himakala'
      OR (SELECT public.himakala_in_division('medinfo'))
    )
  );

DROP POLICY IF EXISTS "foto_kegiatan_update_own" ON storage.objects;
CREATE POLICY "foto_kegiatan_update_media" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'foto-kegiatan'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND (
      (SELECT public.current_user_role()) = 'ketua_himakala'
      OR (SELECT public.himakala_in_division('medinfo'))
    )
  )
  WITH CHECK (
    bucket_id = 'foto-kegiatan'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND (
      (SELECT public.current_user_role()) = 'ketua_himakala'
      OR (SELECT public.himakala_in_division('medinfo'))
    )
  );

DROP POLICY IF EXISTS "foto_kegiatan_delete_own" ON storage.objects;
CREATE POLICY "foto_kegiatan_delete_media" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'foto-kegiatan'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND (
      (SELECT public.current_user_role()) = 'ketua_himakala'
      OR (SELECT public.himakala_in_division('medinfo'))
    )
  );
