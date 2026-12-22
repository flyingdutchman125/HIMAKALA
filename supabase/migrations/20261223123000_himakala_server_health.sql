-- Riwayat kesehatan server dan status untuk Admin Web.
-- Heartbeat database dijalankan pg_cron tiap 5 menit; sampel layanan lain
-- dicatat browser saat halaman Status Server dibuka. Retensi 30 hari.

CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE TABLE IF NOT EXISTS public.himakala_server_health (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  waktu timestamptz NOT NULL DEFAULT now(),
  sumber text NOT NULL CHECK (sumber IN ('cron', 'browser')),
  layanan text NOT NULL CHECK (layanan IN ('database', 'rest', 'auth', 'storage', 'edge')),
  ok boolean NOT NULL,
  latensi_ms integer CHECK (latensi_ms IS NULL OR latensi_ms BETWEEN 0 AND 120000),
  keterangan text NOT NULL DEFAULT '' CHECK (char_length(keterangan) <= 200)
);

CREATE INDEX IF NOT EXISTS himakala_server_health_waktu_idx ON public.himakala_server_health (waktu DESC);
CREATE INDEX IF NOT EXISTS himakala_server_health_layanan_idx ON public.himakala_server_health (layanan, waktu DESC);

ALTER TABLE public.himakala_server_health ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.himakala_server_health FROM PUBLIC, anon, authenticated;
-- Tidak ada grant langsung: data hanya dibaca lewat RPC khusus Admin Web.

CREATE OR REPLACE FUNCTION public.himakala_record_db_health()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE mulai timestamptz := clock_timestamp();
BEGIN
  PERFORM 1;
  INSERT INTO public.himakala_server_health (sumber, layanan, ok, latensi_ms, keterangan)
  VALUES (
    'cron', 'database', true,
    GREATEST(0, round(extract(epoch FROM clock_timestamp() - mulai) * 1000)::integer),
    'Heartbeat pg_cron'
  );
  DELETE FROM public.himakala_server_health WHERE waktu < now() - interval '30 days';
END;
$$;

REVOKE ALL ON FUNCTION public.himakala_record_db_health() FROM PUBLIC, anon, authenticated;

-- Idempoten: buang jadwal lama lewat fungsi resmi pg_cron, lalu daftarkan ulang.
DO $$
BEGIN
  PERFORM cron.unschedule('himakala-db-health');
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
SELECT cron.schedule('himakala-db-health', '*/5 * * * *', 'SELECT public.himakala_record_db_health();');

CREATE OR REPLACE FUNCTION public.himakala_server_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor public.pengguna;
BEGIN
  SELECT * INTO actor FROM public.pengguna
    WHERE auth_user_id = auth.uid() AND status_aktif AND peran = 'admin_web';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akses Admin Web diperlukan' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'waktu', now(),
    'versi_postgres', current_setting('server_version'),
    'ukuran_database', pg_database_size(current_database()),
    'koneksi_aktif', (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()),
    'migrasi_terakhir', (SELECT max(version) FROM supabase_migrations.schema_migrations)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.himakala_server_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.himakala_server_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.himakala_server_health_window(p_hours integer DEFAULT 24)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor public.pengguna;
BEGIN
  SELECT * INTO actor FROM public.pengguna
    WHERE auth_user_id = auth.uid() AND status_aktif AND peran = 'admin_web';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akses Admin Web diperlukan' USING ERRCODE = '42501';
  END IF;
  IF p_hours IS NULL OR p_hours NOT BETWEEN 1 AND 720 THEN
    RAISE EXCEPTION 'Rentang waktu tidak valid' USING ERRCODE = '22023';
  END IF;

  RETURN jsonb_build_object(
    'ringkasan', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'layanan', layanan,
        'total', total,
        'gagal', gagal,
        'latensi_rata', latensi_rata
      ) ORDER BY layanan)
      FROM (
        SELECT layanan,
               count(*)::integer AS total,
               count(*) FILTER (WHERE NOT ok)::integer AS gagal,
               round(avg(latensi_ms))::integer AS latensi_rata
        FROM public.himakala_server_health
        WHERE waktu > now() - make_interval(hours => p_hours)
        GROUP BY layanan
      ) ringkas
    ), '[]'::jsonb),
    'terbaru', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'waktu', waktu,
        'sumber', sumber,
        'layanan', layanan,
        'ok', ok,
        'latensi_ms', latensi_ms,
        'keterangan', keterangan
      ) ORDER BY waktu DESC)
      FROM (
        SELECT * FROM public.himakala_server_health
        WHERE waktu > now() - make_interval(hours => p_hours)
        ORDER BY waktu DESC
        LIMIT 20
      ) terakhir
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.himakala_server_health_window(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.himakala_server_health_window(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.himakala_record_browser_health(
  p_layanan text,
  p_ok boolean,
  p_latensi_ms integer,
  p_keterangan text DEFAULT ''
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor public.pengguna;
BEGIN
  SELECT * INTO actor FROM public.pengguna
    WHERE auth_user_id = auth.uid() AND status_aktif AND peran = 'admin_web';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akses Admin Web diperlukan' USING ERRCODE = '42501';
  END IF;
  IF p_layanan NOT IN ('rest', 'auth', 'storage', 'edge')
     OR p_ok IS NULL
     OR p_latensi_ms IS NULL OR p_latensi_ms NOT BETWEEN 0 AND 120000
     OR char_length(btrim(coalesce(p_keterangan, ''))) > 200
  THEN
    RAISE EXCEPTION 'Sampel kesehatan tidak valid' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.himakala_server_health (sumber, layanan, ok, latensi_ms, keterangan)
  VALUES ('browser', p_layanan, p_ok, p_latensi_ms, btrim(coalesce(p_keterangan, '')));
END;
$$;

REVOKE ALL ON FUNCTION public.himakala_record_browser_health(text, boolean, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.himakala_record_browser_health(text, boolean, integer, text) TO authenticated;
