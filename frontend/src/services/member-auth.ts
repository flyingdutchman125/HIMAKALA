import { supabase } from "@/services/supabase-client";
import type { DivisiSlug, Pengguna } from "@/types/entities";

type ProfileRow = Omit<Pengguna, "status" | "divisi_slug"> & {
  status_aktif: boolean;
  divisi: { slug: DivisiSlug } | null;
};

export const profileColumns = "id,nama,email,nrp,no_wa,foto_url,prodi,peran,id_divisi,status_aktif,divisi(slug)";

export function mapProfile(row: ProfileRow): Pengguna {
  const { status_aktif, divisi, ...profile } = row;
  return { ...profile, status: status_aktif ? "aktif" : "nonaktif", divisi_slug: divisi?.slug };
}

export async function fetchProfile(authUserId: string) {
  if (!supabase) return null;
  const { data, error } = await supabase.from("pengguna").select(profileColumns)
    .eq("auth_user_id", authUserId).maybeSingle<ProfileRow>();
  if (error) throw error;
  return data ? mapProfile(data) : null;
}

const unavailableError = "Layanan HIMAKALA belum tersedia. Coba lagi nanti.";

function passwordErrorMessage(error: { code?: string; message?: string }) {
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
  if (
    message.includes("session") ||
    message.includes("jwt") ||
    message.includes("not authenticated")
  ) {
    return "Sesi reset password sudah berakhir. Minta tautan reset baru dari form masuk.";
  }
  if (message.includes("too many") || message.includes("rate")) {
    return "Terlalu banyak permintaan. Coba lagi beberapa saat lagi.";
  }
  return "Password belum dapat diperbarui. Coba lagi nanti.";
}

async function functionError(error: unknown, fallback: string) {
  let message = fallback;
  const context = (error as { context?: Response } | null)?.context;
  if (context && typeof context.json === "function") {
    try {
      const body = await context.clone().json() as { error?: unknown };
      if (typeof body?.error === "string" && body.error) message = body.error;
    } catch {
      // Use the default message when the function response is not JSON.
    }
  }
  return message;
}

export async function registerMemberRequest(
  body: Record<string, unknown>,
  fallback: string,
): Promise<{ ok: boolean; error?: string; authUserId?: string }> {
  if (!supabase) return { ok: false, error: unavailableError };
  try {
    const { data, error } = await supabase.functions.invoke<{
      ok?: boolean;
      auth_user_id?: string;
      error?: string;
    }>("member-auth", { body });
    if (!error && (data?.ok || data?.auth_user_id)) {
      return { ok: true, authUserId: data.auth_user_id };
    }
    return { ok: false, error: await functionError(error, fallback) };
  } catch {
    return { ok: false, error: fallback };
  }
}

export async function requestPasswordReset(
  identifier: string,
  kataUnik: string,
  ): Promise<{ ok: boolean; error?: string }> {
  const cleanIdentifier = identifier.trim().toLowerCase();
  if (!cleanIdentifier) {
    return { ok: false, error: "Email kampus atau NRP wajib diisi." };
  }
  if (!kataUnik.trim()) {
    return { ok: false, error: "Kata unik keamanan wajib diisi." };
  }
  if (!supabase) return { ok: false, error: unavailableError };

  try {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
      "member-auth",
      {
        body: {
          action: "request-password-reset",
          identifier: cleanIdentifier,
          kata_unik: kataUnik,
        },
      },
    );
    if (!error && data?.ok) return { ok: true };
    return {
      ok: false,
      error: await functionError(
        error,
        "Permintaan reset password belum dapat diproses. Coba lagi nanti.",
      ),
    };
  } catch {
    return { ok: false, error: "Permintaan reset password belum dapat diproses. Coba lagi nanti." };
  }
}

export async function changeMemberPassword(
  password: string,
  kataUnik: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: unavailableError };
  try {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
      "member-auth",
      { body: { action: "change-password", password, kata_unik: kataUnik } },
    );
    if (!error && data?.ok) return { ok: true };
    return {
      ok: false,
      error: await functionError(error, "Password belum dapat diperbarui. Coba lagi nanti."),
    };
  } catch {
    return { ok: false, error: "Password belum dapat diperbarui. Coba lagi nanti." };
  }
}

export async function setSecurityWord(
  kataUnik: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: unavailableError };
  try {
    const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
      "member-auth",
      { body: { action: "set-security-word", kata_unik: kataUnik } },
    );
    if (!error && data?.ok) return { ok: true };
    return {
      ok: false,
      error: await functionError(error, "Kata unik keamanan belum dapat disimpan. Coba lagi nanti."),
    };
  } catch {
    return { ok: false, error: "Kata unik keamanan belum dapat disimpan. Coba lagi nanti." };
  }
}

export async function updateMemberPassword(password: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: unavailableError };
  try {
    const { error } = await supabase.auth.updateUser({ password });
    if (!error) return { ok: true };
    return { ok: false, error: passwordErrorMessage(error) };
  } catch {
    return { ok: false, error: "Password belum dapat diperbarui. Coba lagi nanti." };
  }
}

export async function signInMember(identifier: string, password: string) {
  if (!supabase) return null;
  if (identifier.includes("@")) {
    const { data, error } = await supabase.auth.signInWithPassword({ email: identifier, password });
    return error ? null : data.user;
  }

  const { data, error } = await supabase.functions.invoke<{
    access_token: string;
    refresh_token: string;
  }>("member-auth", { body: { action: "nrp-login", nrp: identifier, password } });
  if (error || !data?.access_token || !data.refresh_token) return null;
  const result = await supabase.auth.setSession(data);
  return result.error ? null : result.data.user;
}
