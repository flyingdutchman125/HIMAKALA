import type { SupabaseClient } from "@supabase/supabase-js";

export type SaveResult<T> = { ok: true; data: T } | { ok: false; error: string };

type FormTable = "aspirasi" | "pengguna" | "pendaftaran";

export async function insertConfirmed<T extends { id: string }>(
  client: SupabaseClient,
  table: FormTable,
  row: { id: string } & Record<string, unknown>,
  columns: string,
  errorMessage: string,
  duplicateMessage: string = errorMessage,
): Promise<SaveResult<T>> {
  let failure = errorMessage;
  try {
    const { data, error, status } = await client.from(table).insert(row).select(columns).single<T>();
    if (!error && data?.id === row.id) return { ok: true, data };

    // Check this exact submission after a conflict or an uncertain response.
    // A retry can conflict with its own row if the previous response was lost.
    if (error?.code === "23505") failure = duplicateMessage;
    else if (error && status >= 400 && status < 500 && status !== 408) return { ok: false, error: failure };
  } catch {
    // The server may have committed before the connection was lost.
  }

  try {
    const { data, error } = await client.from(table).select(columns).eq("id", row.id).maybeSingle<T>();
    if (!error && data?.id === row.id) return { ok: true, data };
  } catch {
    // No positive confirmation is available. Let the same request be retried.
  }
  return { ok: false, error: failure };
}
