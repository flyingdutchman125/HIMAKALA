import { supabase } from "@/services/supabase-client";
import type { DivisiSlug, Pengguna } from "@/types/entities";

type ProfileRow = Omit<Pengguna, "status" | "divisi_slug"> & {
  status_aktif: boolean;
  divisi: { slug: DivisiSlug } | null;
};

export const profileColumns = "id,nama,email,nrp,no_wa,prodi,peran,id_divisi,status_aktif,divisi(slug)";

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
