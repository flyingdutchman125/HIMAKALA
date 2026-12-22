export type HealthService = "database" | "rest" | "auth" | "storage" | "edge";

export interface ServiceProbe {
  layanan: Exclude<HealthService, "database">;
  ok: boolean;
  latensi_ms: number;
  keterangan: string;
}

export interface ServerStatusInfo {
  waktu: string;
  versi_postgres: string;
  ukuran_database: number;
  koneksi_aktif: number;
  migrasi_terakhir: string | null;
}

export interface ServerHealthSummary {
  layanan: HealthService;
  total: number;
  gagal: number;
  latensi_rata: number | null;
}

export interface ServerHealthSample {
  waktu: string;
  sumber: "cron" | "browser";
  layanan: HealthService;
  ok: boolean;
  latensi_ms: number | null;
  keterangan: string;
}

export interface ServerHealthWindow {
  ringkasan: ServerHealthSummary[];
  terbaru: ServerHealthSample[];
}

export const SERVICE_LABELS: Record<HealthService, string> = {
  database: "Database",
  rest: "REST API",
  auth: "Auth",
  storage: "Storage",
  edge: "Edge function",
};

const PROBE_TIMEOUT_MS = 8000;

async function timedFetch(url: string, init: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  const started = performance.now();
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    return {
      ok: response.ok,
      status: response.status,
      latensi_ms: Math.round(performance.now() - started),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      latensi_ms: Math.round(performance.now() - started),
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Cek layanan Supabase dari browser. REST diuji lewat tabel publik ringan
 * karena root PostgREST dapat membalas 401 pada deployment tertentu.
 */
export async function probeServices(): Promise<ServiceProbe[]> {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !key) return [];

  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const [rest, auth, storage, edge] = await Promise.all([
    timedFetch(`${url}/rest/v1/divisi?select=id&limit=1`, { headers }),
    timedFetch(`${url}/auth/v1/health`, { headers }),
    timedFetch(`${url}/storage/v1/status`, { headers }),
    timedFetch(`${url}/functions/v1/member-auth`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "ping" }),
    }),
  ]);

  const describe = (name: string, result: { ok: boolean; status: number }) =>
    result.status === 0
      ? `${name}: tidak dapat dihubungi`
      : `${name}: HTTP ${result.status}`;

  return [
    {
      layanan: "rest",
      ok: rest.ok,
      latensi_ms: rest.latensi_ms,
      keterangan: describe("REST API", rest),
    },
    {
      layanan: "auth",
      ok: auth.ok,
      latensi_ms: auth.latensi_ms,
      keterangan: describe("Auth", auth),
    },
    {
      layanan: "storage",
      ok: storage.ok,
      latensi_ms: storage.latensi_ms,
      keterangan: describe("Storage", storage),
    },
    {
      // Edge function membalas 400 untuk aksi tidak dikenal; itu berarti hidup.
      layanan: "edge",
      ok: edge.status > 0 && edge.status < 500,
      latensi_ms: edge.latensi_ms,
      keterangan: describe("Edge function member-auth", edge),
    },
  ];
}
