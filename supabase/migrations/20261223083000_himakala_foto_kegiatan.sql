-- Foto kegiatan untuk berita dan galeri: kolom URL + bucket penyimpanan.

ALTER TABLE public.berita ADD COLUMN IF NOT EXISTS foto_url text;
ALTER TABLE public.galeri ADD COLUMN IF NOT EXISTS foto_url text;

ALTER TABLE public.berita DROP CONSTRAINT IF EXISTS berita_foto_url_check;
ALTER TABLE public.berita ADD CONSTRAINT berita_foto_url_check CHECK (
  foto_url IS NULL OR (
    char_length(foto_url) <= 500
    AND foto_url LIKE '%/storage/v1/object/public/foto-kegiatan/%'
  )
);

ALTER TABLE public.galeri DROP CONSTRAINT IF EXISTS galeri_foto_url_check;
ALTER TABLE public.galeri ADD CONSTRAINT galeri_foto_url_check CHECK (
  foto_url IS NULL OR (
    char_length(foto_url) <= 500
    AND foto_url LIKE '%/storage/v1/object/public/foto-kegiatan/%'
  )
);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('foto-kegiatan', 'foto-kegiatan', true, 2097152, ARRAY['image/webp', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Baca publik: foto tampil di halaman berita & galeri.
DROP POLICY IF EXISTS "foto_kegiatan_public_read" ON storage.objects;
CREATE POLICY "foto_kegiatan_public_read" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'foto-kegiatan');

-- Unggah/ubah/hapus hanya di folder <auth.uid()>/ milik pengunggah.
DROP POLICY IF EXISTS "foto_kegiatan_insert_own" ON storage.objects;
CREATE POLICY "foto_kegiatan_insert_own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'foto-kegiatan'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "foto_kegiatan_update_own" ON storage.objects;
CREATE POLICY "foto_kegiatan_update_own" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'foto-kegiatan'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'foto-kegiatan'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "foto_kegiatan_delete_own" ON storage.objects;
CREATE POLICY "foto_kegiatan_delete_own" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'foto-kegiatan'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
