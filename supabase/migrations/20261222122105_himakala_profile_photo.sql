-- Foto profil anggota: kolom URL di pengguna + bucket penyimpanan dengan akses per pemilik.

ALTER TABLE public.pengguna ADD COLUMN IF NOT EXISTS foto_url text;

ALTER TABLE public.pengguna DROP CONSTRAINT IF EXISTS pengguna_foto_url_check;
ALTER TABLE public.pengguna ADD CONSTRAINT pengguna_foto_url_check CHECK (
  foto_url IS NULL OR (
    char_length(foto_url) <= 500
    AND foto_url LIKE '%/storage/v1/object/public/foto-profil/%'
  )
);

GRANT UPDATE (foto_url) ON public.pengguna TO authenticated;

-- Pemilik akun hanya boleh mengisi foto_url dengan berkas di foldernya sendiri.
DROP POLICY IF EXISTS update_own_profile ON public.pengguna;
CREATE POLICY update_own_profile ON public.pengguna FOR UPDATE TO authenticated
  USING (auth_user_id = (SELECT auth.uid()) AND status_aktif)
  WITH CHECK (
    auth_user_id = (SELECT auth.uid())
    AND status_aktif
    AND char_length(btrim(nama)) BETWEEN 2 AND 120
    AND (no_wa IS NULL OR no_wa ~ '^(0|[+]62|62)8[0-9]{8,13}$')
    AND (prodi IS NULL OR prodi IN ('Teknik Informatika', 'Multimedia Broadcasting'))
    AND (
      foto_url IS NULL
      OR foto_url LIKE '%/storage/v1/object/public/foto-profil/' || (SELECT auth.uid())::text || '/%'
    )
  );

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('foto-profil', 'foto-profil', true, 2097152, ARRAY['image/webp', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Baca publik: avatar ditampilkan di halaman publik dan menu akun.
DROP POLICY IF EXISTS "foto_profil_public_read" ON storage.objects;
CREATE POLICY "foto_profil_public_read" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'foto-profil');

-- Tulis/ubah/hapus hanya di folder <auth.uid()>/ milik sendiri.
DROP POLICY IF EXISTS "foto_profil_insert_own" ON storage.objects;
CREATE POLICY "foto_profil_insert_own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'foto-profil'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "foto_profil_update_own" ON storage.objects;
CREATE POLICY "foto_profil_update_own" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'foto-profil'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'foto-profil'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "foto_profil_delete_own" ON storage.objects;
CREATE POLICY "foto_profil_delete_own" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'foto-profil'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
