import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";
export const sessionStorageKey = "himakala-supabase-session";

export const isSupabaseConfigured = Boolean(
  /^https?:\/\//i.test(supabaseUrl) &&
    supabaseAnonKey &&
    !supabaseUrl.includes("your-project-ref") &&
    !supabaseUrl.includes("placeholder")
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: typeof window !== "undefined",
      storage: typeof window === "undefined" ? undefined : window.sessionStorage,
      storageKey: sessionStorageKey,
    },
  })
  : null;

