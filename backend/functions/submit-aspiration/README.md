# Pengiriman aspirasi

Portal memanggil RPC `himakala_submit_aspiration` dalam [migrasi 04](../../database/04_supabase_auth_rls.sql). RPC memvalidasi input di server, membuang identitas pengirim jika anonim, dan menerbitkan kode pelacakan. Berkas TypeScript di folder ini merupakan helper historis untuk tes, tanpa endpoint yang perlu dideploy.
