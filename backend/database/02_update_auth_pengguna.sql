-- Opsi login lama sudah dihentikan. Gunakan 04_supabase_auth_rls.sql.
DO $$ BEGIN RAISE EXCEPTION 'Migrasi ini sudah digantikan oleh 04_supabase_auth_rls.sql'; END $$;
