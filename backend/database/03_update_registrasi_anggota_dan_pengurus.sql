-- Migrasi profil dan pengangkatan pengurus sekarang ada di 04_supabase_auth_rls.sql.
DO $$ BEGIN RAISE EXCEPTION 'Migrasi ini sudah digantikan oleh 04_supabase_auth_rls.sql'; END $$;
