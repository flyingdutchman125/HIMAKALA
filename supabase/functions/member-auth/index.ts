import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

const KATA_UNIK_ITERATIONS = 120_000;
const KATA_UNIK_PATTERN = /^[a-z0-9 ._-]+$/;

function json(data: Record<string, unknown>, status: number) {
  return Response.json(data, { status, headers });
}

function passwordResetRedirect(request: Request) {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  try {
    const url = new URL(origin);
    const isLocal = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
    if (url.protocol !== "https:" && !isLocal) return null;
    if (url.username || url.password) return null;
    return new URL("/reset-password", url.origin).toString();
  } catch {
    return null;
  }
}

function normalizeKataUnik(value: unknown) {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function kataUnikError(value: unknown, password?: unknown) {
  const clean = normalizeKataUnik(value);
  if (!clean) return "Kata unik keamanan wajib diisi.";
  if (
    clean.length < 6 ||
    clean.length > 64 ||
    !KATA_UNIK_PATTERN.test(clean) ||
    !/[a-z]/.test(clean)
  ) {
    return "Kata unik keamanan minimal 6 karakter, memuat huruf, dan hanya boleh berisi huruf, angka, spasi, titik, garis bawah, atau strip.";
  }
  if (typeof password === "string" && clean === password.trim().toLowerCase()) {
    return "Kata unik keamanan tidak boleh sama dengan password.";
  }
  return null;
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function deriveKataUnik(normalized: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(normalized),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

async function hashKataUnik(value: unknown) {
  const normalized = normalizeKataUnik(value);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await deriveKataUnik(normalized, salt, KATA_UNIK_ITERATIONS);
  return `pbkdf2_sha256$${KATA_UNIK_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(hash)}`;
}

async function verifyKataUnik(value: unknown, stored: string) {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 1_000_000) return false;
  try {
    const salt = base64ToBytes(parts[2]);
    const expected = base64ToBytes(parts[3]);
    const actual = await deriveKataUnik(normalizeKataUnik(value), salt, iterations);
    if (actual.length !== expected.length) return false;
    let difference = 0;
    for (let index = 0; index < actual.length; index++) {
      difference |= actual[index] ^ expected[index];
    }
    return difference === 0;
  } catch {
    return false;
  }
}

function passwordUpdateErrorMessage(error: { code?: string; message?: string }) {
  const code = error.code?.toLowerCase() || "";
  const message = error.message?.toLowerCase() || "";
  if (
    code === "same_password" ||
    message.includes("different from the old password") ||
    message.includes("should be different")
  ) {
    return "Password baru harus berbeda dari password sebelumnya.";
  }
  if (
    code === "weak_password" ||
    message.includes("password should be") ||
    message.includes("password is too weak")
  ) {
    return "Password baru terlalu lemah. Gunakan minimal 6 karakter.";
  }
  if (message.includes("too many") || message.includes("rate")) {
    return "Terlalu banyak permintaan. Coba lagi beberapa saat lagi.";
  }
  return "Password belum dapat diperbarui. Coba lagi nanti.";
}

type AuthLookup =
  | { ok: true; userId: string; profileId: string }
  | { ok: false; response: Response };

async function authenticatedActiveProfile(
  request: Request,
  service: ReturnType<typeof createClient>,
  auth: Record<string, boolean>,
  url: string,
  anonKey: string,
): Promise<AuthLookup> {
  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token || !authorization) return { ok: false, response: json({ error: "Silakan masuk kembali." }, 401) };

  const caller = createClient(url, anonKey, { auth, global: { headers: { Authorization: authorization } } });
  const { data: identity, error: identityError } = await caller.auth.getUser(token);
  if (identityError || !identity.user) {
    return { ok: false, response: json({ error: "Silakan masuk kembali." }, 401) };
  }

  const { data: profile, error: profileError } = await service.from("pengguna")
    .select("id,status_aktif").eq("auth_user_id", identity.user.id).maybeSingle();
  if (profileError) {
    return { ok: false, response: json({ error: "Layanan akun belum tersedia." }, 503) };
  }
  if (!profile?.status_aktif) {
    return {
      ok: false,
      response: json({ error: "Profil anggota belum aktif. Hubungi Ketua atau Sekretaris HIMAKALA." }, 403),
    };
  }
  return { ok: true, userId: identity.user.id, profileId: profile.id };
}

async function saveSecurityWord(
  service: ReturnType<typeof createClient>,
  profileId: string,
  kataUnikHash: string,
) {
  const { error } = await service.from("pengguna_keamanan").upsert({
    pengguna_id: profileId,
    kata_unik_hash: kataUnikHash,
    diperbarui_pada: new Date().toISOString(),
  });
  return error;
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

    if (payload?.action === "request-password-reset") {
      const identifier = typeof payload.identifier === "string"
        ? payload.identifier.trim().toLowerCase()
        : "";
      const validEmail = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(identifier);
      const validNrp = /^\d{8,14}$/.test(identifier);
      if (!identifier || identifier.length > 254 || (!validEmail && !validNrp)) {
        return json({ error: "Masukkan email yang valid atau NRP 8–14 digit." }, 400);
      }
      const kataUnikInvalid = kataUnikError(payload.kata_unik);
      if (kataUnikInvalid) return json({ error: kataUnikInvalid }, 400);

      const redirectTo = passwordResetRedirect(request);
      if (!redirectTo) return json({ error: "Permintaan tidak valid." }, 400);

      const { data: profile, error: profileError } = await service.from("pengguna")
        .select("id,email,auth_user_id,status_aktif")
        .eq(validNrp ? "nrp" : "email", identifier)
        .maybeSingle();
      if (profileError) return json({ error: "Layanan akun belum tersedia." }, 503);

      if (!profile?.auth_user_id || !profile.status_aktif || typeof profile.email !== "string") {
        return json({ error: "Email/NRP atau kata unik keamanan tidak cocok." }, 400);
      }

      const { data: secret, error: secretError } = await service.from("pengguna_keamanan")
        .select("kata_unik_hash").eq("pengguna_id", profile.id).maybeSingle();
      if (secretError) return json({ error: "Layanan akun belum tersedia." }, 503);

      // Akun wajib sudah memiliki kata unik keamanan. Akun lama yang belum
      // mengaturnya harus masuk ke profil terlebih dahulu untuk mengaturnya.
      if (
        !secret?.kata_unik_hash ||
        !(await verifyKataUnik(payload.kata_unik, secret.kata_unik_hash))
      ) {
        return json({ error: "Email/NRP atau kata unik keamanan tidak cocok." }, 400);
      }

      const publicClient = createClient(url, anonKey, { auth });
      const { error } = await publicClient.auth.resetPasswordForEmail(profile.email, { redirectTo });
      if (error?.status === 429) {
        return json({ error: "Terlalu banyak permintaan reset password. Coba lagi nanti." }, 429);
      }
      if (error) return json({ error: "Email reset password belum dapat dikirim. Coba lagi nanti." }, 502);
      return json({ ok: true }, 200);
    }

    if (payload?.action === "register-member") {
      const { password } = payload;
      const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
      const nama = typeof payload.nama === "string" ? payload.nama.trim() : "";
      const nrp = typeof payload.nrp === "string" ? payload.nrp.trim() : "";
      const noWa = typeof payload.no_wa === "string" ? payload.no_wa.trim() : "";
      const prodi = typeof payload.prodi === "string" ? payload.prodi : "";

      if (
        !email || email.length > 254 ||
        !/^[a-z0-9._%+-]+@([a-z0-9-]+\.)?student\.pens\.ac\.id$/i.test(email) ||
        typeof password !== "string" || password.length < 6 || password.length > 256 ||
        typeof nama !== "string" || nama.length < 2 || nama.length > 120 ||
        typeof nrp !== "string" || !/^\d{8,14}$/.test(nrp) ||
        typeof noWa !== "string" || !/^(0|\+62|62)8[0-9]{8,13}$/.test(noWa) ||
        !["Teknik Informatika", "Multimedia Broadcasting"].includes(prodi)
      ) {
        return json({ error: "Data anggota tidak valid." }, 400);
      }
      const kataUnikInvalid = kataUnikError(payload.kata_unik, password);
      if (kataUnikInvalid) return json({ error: kataUnikInvalid }, 400);

      const registrationError = "Registrasi belum dapat dikonfirmasi. Periksa email dan NRP, lalu coba lagi.";
      const { data: existingEmail, error: emailLookupError } = await service.from("pengguna")
        .select("id").eq("email", email).maybeSingle();
      if (emailLookupError) return json({ error: "Layanan akun belum tersedia." }, 503);
      if (existingEmail) return json({ error: registrationError }, 400);
      const { data: existingNrp, error: nrpLookupError } = await service.from("pengguna")
        .select("id").eq("nrp", nrp).maybeSingle();
      if (nrpLookupError) return json({ error: "Layanan akun belum tersedia." }, 503);
      if (existingNrp) return json({ error: registrationError }, 400);

      const kataUnikHash = await hashKataUnik(payload.kata_unik);
      const publicClient = createClient(url, anonKey, { auth });
      const { data, error } = await publicClient.auth.signUp({
        email,
        password,
        options: {
          data: {
            himakala_profile: { nama, nrp, no_wa: noWa, prodi },
          },
        },
      });
      if (error?.status === 429) return json({ error: "Terlalu banyak percobaan. Coba lagi nanti." }, 429);
      if (error || !data.user || data.user.identities?.length === 0) {
        return json({ error: registrationError }, 400);
      }

      const { data: profile, error: profileError } = await service.from("pengguna")
        .select("id").eq("auth_user_id", data.user.id).maybeSingle();
      if (profileError) return json({ error: "Layanan akun belum tersedia." }, 503);
      if (!profile) {
        await service.auth.admin.deleteUser(data.user.id);
        return json({ error: registrationError }, 500);
      }

      const secretError = await saveSecurityWord(service, profile.id, kataUnikHash);
      if (secretError) {
        await service.auth.admin.deleteUser(data.user.id);
        return json({ error: "Layanan akun belum tersedia." }, 503);
      }
      return json({ ok: true, auth_user_id: data.user.id }, 201);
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
      const kataUnikInvalid = kataUnikError(payload.kata_unik, password);
      if (kataUnikInvalid) return json({ error: kataUnikInvalid }, 400);

      const kataUnikHash = await hashKataUnik(payload.kata_unik);
      const { data, error } = await service.auth.admin.createUser({
        email: email.toLowerCase(),
        password,
        email_confirm: true,
        user_metadata: { himakala_profile: { nama: nama.trim(), nrp, no_wa, prodi } },
      });
      if (error || !data.user) {
        return json({ error: "Akun belum dapat dibuat. Periksa email, NRP, dan kata unik." }, 400);
      }

      const { data: profile, error: profileError } = await service.from("pengguna")
        .select("id").eq("auth_user_id", data.user.id).maybeSingle();
      if (profileError || !profile) {
        await service.auth.admin.deleteUser(data.user.id);
        return json({ error: "Layanan akun belum tersedia." }, 503);
      }
      const secretError = await saveSecurityWord(service, profile.id, kataUnikHash);
      if (secretError) {
        await service.auth.admin.deleteUser(data.user.id);
        return json({ error: "Layanan akun belum tersedia." }, 503);
      }
      return json({ ok: true, auth_user_id: data.user.id }, 201);
    }

    if (payload?.action === "set-security-word") {
      const kataUnikInvalid = kataUnikError(payload.kata_unik);
      if (kataUnikInvalid) return json({ error: kataUnikInvalid }, 400);
      const identity = await authenticatedActiveProfile(request, service, auth, url, anonKey);
      if (!identity.ok) return identity.response;

      const kataUnikHash = await hashKataUnik(payload.kata_unik);
      const secretError = await saveSecurityWord(service, identity.profileId, kataUnikHash);
      if (secretError) return json({ error: "Layanan akun belum tersedia." }, 503);
      return json({ ok: true }, 200);
    }

    if (payload?.action === "change-password") {
      const { password } = payload;
      if (typeof password !== "string" || password.length < 6 || password.length > 256) {
        return json({ error: "Password baru minimal terdiri dari 6 karakter." }, 400);
      }
      const kataUnikInvalid = kataUnikError(payload.kata_unik, password);
      if (kataUnikInvalid) return json({ error: kataUnikInvalid }, 400);

      const identity = await authenticatedActiveProfile(request, service, auth, url, anonKey);
      if (!identity.ok) return identity.response;

      const { data: secret, error: secretError } = await service.from("pengguna_keamanan")
        .select("kata_unik_hash").eq("pengguna_id", identity.profileId).maybeSingle();
      if (secretError) return json({ error: "Layanan akun belum tersedia." }, 503);
      if (!secret?.kata_unik_hash) {
        return json({ error: "Atur kata unik keamanan di profil terlebih dahulu sebelum mengubah password." }, 400);
      }
      const matches = await verifyKataUnik(payload.kata_unik, secret.kata_unik_hash);
      if (!matches) return json({ error: "Kata unik keamanan tidak cocok." }, 400);

      const { error } = await service.auth.admin.updateUserById(identity.userId, { password });
      if (error) {
        return json({ error: passwordUpdateErrorMessage(error) }, error.status === 429 ? 429 : 400);
      }
      return json({ ok: true }, 200);
    }

    return json({ error: "Permintaan tidak valid." }, 400);
  } catch {
    return json({ error: "Permintaan akun gagal diproses." }, 400);
  }
});
