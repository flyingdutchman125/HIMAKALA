-- Konfigurasi menu web: aktif/nonaktif, label, dan urutan.
-- Menu publik dapat dibaca publik; menu admin hanya untuk admin_web.
-- Penulisan hanya lewat RPC public.himakala_update_menu_config.

CREATE TABLE public.himakala_menu_config (
  scope text NOT NULL CHECK (scope IN ('publik', 'admin')),
  item_key text NOT NULL CHECK (item_key ~ '^(publik|admin):[a-z0-9-]{1,40}$'),
  label text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 40),
  aktif boolean NOT NULL DEFAULT true,
  urutan integer NOT NULL DEFAULT 0 CHECK (urutan BETWEEN 0 AND 999),
  diperbarui_pada timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, item_key)
);

ALTER TABLE public.himakala_menu_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.himakala_menu_config FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.himakala_menu_config TO anon, authenticated;

CREATE POLICY read_public_menu ON public.himakala_menu_config
  FOR SELECT TO anon, authenticated
  USING (scope = 'publik');

CREATE POLICY read_admin_menu ON public.himakala_menu_config
  FOR SELECT TO authenticated
  USING ((SELECT public.current_user_role()) = 'admin_web');

CREATE OR REPLACE FUNCTION public.himakala_update_menu_config(items jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor public.pengguna;
  v_item jsonb;
  v_key text;
  v_label text;
  v_aktif boolean;
  v_urutan integer;
BEGIN
  SELECT * INTO actor FROM public.pengguna
    WHERE auth_user_id = auth.uid() AND status_aktif AND peran = 'admin_web';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akses Admin Web diperlukan' USING ERRCODE = '42501';
  END IF;

  IF items IS NULL OR jsonb_typeof(items) <> 'array' OR jsonb_array_length(items) > 100 THEN
    RAISE EXCEPTION 'Konfigurasi menu tidak valid' USING ERRCODE = '22023';
  END IF;

  -- Validasi seluruh item dulu agar tidak tersimpan setengah jalan.
  FOR v_item IN SELECT value FROM jsonb_array_elements(items) LOOP
    v_key := v_item->>'key';
    v_label := btrim(coalesce(v_item->>'label', ''));
    IF v_key IS NULL OR v_key !~ '^(publik|admin):[a-z0-9-]{1,40}$'
       OR char_length(v_label) NOT BETWEEN 1 AND 40
       OR jsonb_typeof(v_item->'aktif') <> 'boolean'
       OR coalesce(v_item->>'urutan', '') !~ '^[0-9]{1,3}$'
    THEN
      RAISE EXCEPTION 'Item menu tidak valid' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(items) LOOP
    v_key := v_item->>'key';
    v_label := btrim(v_item->>'label');
    v_aktif := (v_item->>'aktif')::boolean;
    v_urutan := (v_item->>'urutan')::integer;
    INSERT INTO public.himakala_menu_config (scope, item_key, label, aktif, urutan, diperbarui_pada)
    VALUES (split_part(v_key, ':', 1), v_key, v_label, v_aktif, v_urutan, now())
    ON CONFLICT (scope, item_key) DO UPDATE SET
      label = EXCLUDED.label,
      aktif = EXCLUDED.aktif,
      urutan = EXCLUDED.urutan,
      diperbarui_pada = now();
  END LOOP;

  INSERT INTO public.log_aktivitas (id_pengguna, nama_pengguna, peran_pengguna, aksi, objek)
  VALUES (actor.id, actor.nama, actor.peran, 'UBAH_MENU_WEB', 'Konfigurasi menu web');
END;
$$;

REVOKE ALL ON FUNCTION public.himakala_update_menu_config(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.himakala_update_menu_config(jsonb) TO authenticated;

-- Admin web boleh melihat log perubahan menu miliknya.
ALTER POLICY web_admin_audit_log ON public.log_aktivitas USING (
  (SELECT public.current_user_role()) = 'admin_web'
  AND peran_pengguna = 'admin_web'
  AND aksi IN ('ANGKAT_KETUA', 'UBAH_PENGATURAN_WEB', 'UBAH_MENU_WEB')
);
