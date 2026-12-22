GRANT UPDATE (nama, no_wa, prodi) ON public.pengguna TO authenticated;

DROP POLICY IF EXISTS update_own_profile ON public.pengguna;
CREATE POLICY update_own_profile ON public.pengguna FOR UPDATE TO authenticated
  USING (auth_user_id = (SELECT auth.uid()) AND status_aktif)
  WITH CHECK (
    auth_user_id = (SELECT auth.uid())
    AND status_aktif
    AND char_length(btrim(nama)) BETWEEN 2 AND 120
    AND (no_wa IS NULL OR no_wa ~ '^(0|[+]62|62)8[0-9]{8,13}$')
    AND (prodi IS NULL OR prodi IN ('Teknik Informatika', 'Multimedia Broadcasting'))
  );
