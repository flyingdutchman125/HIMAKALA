-- Kata unik keamanan pribadi untuk verifikasi lupa password dan ubah password.
-- Nilainya hanya berupa hash PBKDF2 yang dibuat oleh edge function member-auth.
-- Tabel ini tidak dapat dibaca/ditulis oleh anon atau authenticated; hanya service_role.

CREATE TABLE IF NOT EXISTS public.pengguna_keamanan (
  pengguna_id uuid PRIMARY KEY REFERENCES public.pengguna(id) ON DELETE CASCADE,
  kata_unik_hash text NOT NULL CHECK (char_length(kata_unik_hash) BETWEEN 32 AND 500),
  dibuat_pada timestamptz NOT NULL DEFAULT now(),
  diperbarui_pada timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.pengguna_keamanan ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.pengguna_keamanan FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pengguna_keamanan TO service_role;
