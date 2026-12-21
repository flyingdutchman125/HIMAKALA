import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

function json(data: Record<string, unknown>, status: number) {
  return Response.json(data, { status, headers });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json({ error: "Permintaan tidak valid." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Layanan akun belum tersedia." }, 503);

  try {
    const raw = await request.text();
    if (raw.length > 4096) return json({ error: "Permintaan terlalu besar." }, 413);
    const payload = JSON.parse(raw);
    const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
    const service = createClient(url, serviceKey, { auth });

    if (payload?.action === "nrp-login") {
      const { nrp, password } = payload;
      const invalidLogin = () => json({ error: "NRP atau password tidak cocok." }, 401);
      if (typeof nrp !== "string" || !/^\d{8,14}$/.test(nrp) ||
        typeof password !== "string" || !password || password.length > 256) return invalidLogin();

      const { data: profile, error: profileError } = await service.from("pengguna")
        .select("email,auth_user_id,status_aktif").eq("nrp", nrp).maybeSingle();
      if (profileError) return json({ error: "Layanan akun belum tersedia." }, 503);

      const publicClient = createClient(url, anonKey, { auth });
      const { data, error } = await publicClient.auth.signInWithPassword({
        email: profile?.auth_user_id && profile.status_aktif ? profile.email : "unavailable@example.invalid",
        password,
      });
      if (error?.status === 429) return json({ error: "Terlalu banyak percobaan. Coba lagi nanti." }, 429);
      if (error || !profile?.status_aktif || !data.session || data.user?.id !== profile.auth_user_id) {
        return invalidLogin();
      }
      return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }, 200);
    }

    if (payload?.action === "create-member") {
      const authorization = request.headers.get("Authorization");
      const token = authorization?.match(/^Bearer (\S+)$/i)?.[1];
      if (!token || !authorization) return json({ error: "Silakan masuk kembali." }, 401);

      const caller = createClient(url, anonKey, { auth, global: { headers: { Authorization: authorization } } });
      const { data: identity, error: identityError } = await caller.auth.getUser(token);
      if (identityError || !identity.user) return json({ error: "Silakan masuk kembali." }, 401);
      const { data: role, error: roleError } = await caller.rpc("current_user_role");
      if (roleError || (role !== "ketua_himakala" && role !== "sekretaris")) {
        return json({ error: "Akses pengurus ditolak." }, 403);
      }

      const { email, password, nama, nrp, no_wa, prodi } = payload;
      if (typeof email !== "string" || email.length > 254 ||
        !/^[a-z0-9._%+-]+@([a-z0-9-]+\.)?student\.pens\.ac\.id$/i.test(email) ||
        typeof password !== "string" || password.length < 6 || password.length > 256 ||
        typeof nama !== "string" || nama.trim().length < 2 || nama.length > 120 ||
        typeof nrp !== "string" || !/^\d{8,14}$/.test(nrp) ||
        typeof no_wa !== "string" || !/^(0|\+62|62)8[0-9]{8,13}$/.test(no_wa) ||
        !["Teknik Informatika", "Multimedia Broadcasting"].includes(prodi)) {
        return json({ error: "Data anggota tidak valid." }, 400);
      }

      const { data, error } = await service.auth.admin.createUser({
        email: email.toLowerCase(),
        password,
        email_confirm: true,
        user_metadata: { himakala_profile: { nama: nama.trim(), nrp, no_wa, prodi } },
      });
      if (error || !data.user) return json({ error: "Akun belum dapat dibuat. Periksa email dan NRP." }, 400);
      return json({ auth_user_id: data.user.id }, 201);
    }

    return json({ error: "Permintaan tidak valid." }, 400);
  } catch {
    return json({ error: "Permintaan akun gagal diproses." }, 400);
  }
});
