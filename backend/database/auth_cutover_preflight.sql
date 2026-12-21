-- Run as a project administrator. This report contains counts only.
BEGIN READ ONLY;

SELECT
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pengguna' AND column_name = 'password'
  ) AS uses_legacy_password_column,
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pengguna' AND column_name = 'auth_user_id'
  ) AS has_auth_link_column;

SELECT
  p.peran,
  coalesce(d.slug, 'tanpa-divisi') AS divisi,
  count(*) FILTER (WHERE p.status_aktif) AS aktif,
  count(*) FILTER (WHERE p.status_aktif AND linked.id IS NOT NULL) AS auth_tertaut,
  count(*) FILTER (WHERE p.status_aktif AND linked.id IS NULL AND candidate.id IS NOT NULL) AS kandidat_verifikasi,
  count(*) FILTER (WHERE p.status_aktif AND linked.id IS NULL AND candidate.id IS NULL) AS perlu_akun_auth
FROM public.pengguna p
LEFT JOIN public.divisi d ON d.id = p.id_divisi
LEFT JOIN auth.users linked ON linked.id = (to_jsonb(p)->>'auth_user_id')::uuid
  AND linked.email_confirmed_at IS NOT NULL AND lower(linked.email) = lower(p.email)
LEFT JOIN LATERAL (
  SELECT a.id
  FROM auth.users a
  WHERE lower(a.email) = lower(p.email) AND a.email_confirmed_at IS NOT NULL
  LIMIT 1
) candidate ON linked.id IS NULL
GROUP BY p.peran, d.slug
ORDER BY p.peran, d.slug;

ROLLBACK;
