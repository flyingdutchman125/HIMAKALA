# Pelacakan aspirasi

Portal memanggil RPC `himakala_track_aspiration` dalam [migrasi 04](../../database/04_supabase_auth_rls.sql). Hasilnya mencakup status, kode tiket, tanggal kirim, dan balasan. Tabel aspirasi dan isi asli dibatasi untuk pengurus yang berwenang. Kode pendek lama hanya berlaku untuk pencarian internal pengurus. Berkas TypeScript di folder ini merupakan helper historis untuk tes, tanpa endpoint yang perlu dideploy.
