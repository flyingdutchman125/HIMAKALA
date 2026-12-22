import { useEffect, useRef, useState } from "react";
import { Activity, Database, HardDrive, RefreshCw, Server, ShieldCheck, Zap } from "lucide-react";
import { PixelBar } from "@/components/shared/PixelPanels";
import { useHimakalaStore } from "@/services/himakala-store";
import {
  probeServices,
  SERVICE_LABELS,
  type HealthService,
  type ServerHealthWindow,
  type ServerStatusInfo,
  type ServiceProbe,
} from "@/services/server-status";

const WINDOWS = [
  { hours: 24, label: "24 jam" },
  { hours: 168, label: "7 hari" },
  { hours: 720, label: "30 hari" },
];

const serviceIcons: Record<HealthService, typeof Server> = {
  database: Database,
  rest: Server,
  auth: ShieldCheck,
  storage: HardDrive,
  edge: Zap,
};

function formatBytes(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const amount = value / 1024 ** index;
  return `${amount.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatWaktu(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
}

export function ServerStatusPanel() {
  const { readServerStatus, readServerHealth, recordBrowserHealth } = useHimakalaStore();
  const [probes, setProbes] = useState<ServiceProbe[]>([]);
  const [status, setStatus] = useState<ServerStatusInfo | null>(null);
  const [history, setHistory] = useState<ServerHealthWindow | null>(null);
  const [hours, setHours] = useState(24);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const startedRef = useRef(false);

  async function check(windowHours = hours) {
    setChecking(true);
    setError("");
    try {
      const results = await probeServices();
      setProbes(results);
      const [statusData, historyData] = await Promise.all([
        readServerStatus(),
        readServerHealth(windowHours),
      ]);
      setStatus(statusData);
      setHistory(historyData);
      if (!statusData) {
        setError("Status database belum dapat dibaca. Pastikan Anda masuk sebagai Admin Web.");
      }
      await Promise.all(
        results.map((probe) =>
          recordBrowserHealth(probe.layanan, probe.ok, probe.latensi_ms, probe.keterangan),
        ),
      );
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void check(24);
    // Cukup sekali saat panel dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const databaseOk = Boolean(status);
  const cards: { layanan: HealthService; ok: boolean; latensi: number | null; keterangan: string }[] = [
    {
      layanan: "database",
      ok: databaseOk,
      latensi: null,
      keterangan: databaseOk ? "Terhubung" : "Tidak terhubung",
    },
    ...probes.map((probe) => ({
      layanan: probe.layanan as HealthService,
      ok: probe.ok,
      latensi: probe.latensi_ms,
      keterangan: probe.keterangan,
    })),
  ];
  const summaries = history?.ringkasan ?? [];
  const samples = history?.terbaru ?? [];

  return (
    <div className="space-y-6">
      <section className="pixel-panel" aria-labelledby="heading-status-server">
        <PixelBar icon={Activity}>
          <h2 id="heading-status-server" className="pixel-panel-title">Status server</h2>
        </PixelBar>
        <div className="pixel-content space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              Cek langsung dari browser ditambah heartbeat database tiap 5 menit.
            </p>
            <button
              type="button"
              onClick={() => void check()}
              disabled={checking}
              className="pixel-action disabled:opacity-60"
            >
              <RefreshCw className={checking ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} aria-hidden="true" />
              {checking ? "Memeriksa…" : "Periksa ulang"}
            </button>
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {cards.map((card) => {
              const Icon = serviceIcons[card.layanan];
              return (
                <article key={card.layanan} className="rounded-2xl bg-white p-3 ink-border">
                  <div className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5 text-[#0B1938]" aria-hidden="true" />
                    <span className="text-xs font-bold text-[#0B1938]">
                      {SERVICE_LABELS[card.layanan]}
                    </span>
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-bold">
                    <span
                      aria-hidden="true"
                      className={`inline-block h-2.5 w-2.5 rounded-full ${card.ok ? "bg-[#1F9D74]" : "bg-[#D64545]"}`}
                    />
                    {card.ok ? "Normal" : "Gangguan"}
                  </p>
                  <p className="mt-1 text-[11px] text-[#3B4E73]">
                    {card.latensi === null ? card.keterangan : `${card.latensi} ms`}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <section className="pixel-panel lg:col-span-5" data-tone="sky" aria-labelledby="heading-info-db">
          <PixelBar icon={Database}>
            <h2 id="heading-info-db" className="pixel-panel-title">Info database</h2>
          </PixelBar>
          <dl className="pixel-content space-y-3 text-sm">
            <div>
              <dt className="text-xs text-[#3B4E73]">Versi Postgres</dt>
              <dd className="font-bold">{status?.versi_postgres ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#3B4E73]">Ukuran database</dt>
              <dd className="font-bold">{status ? formatBytes(status.ukuran_database) : "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#3B4E73]">Koneksi aktif</dt>
              <dd className="font-bold">{status?.koneksi_aktif ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#3B4E73]">Migrasi terakhir</dt>
              <dd className="font-bold [overflow-wrap:anywhere]">{status?.migrasi_terakhir ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#3B4E73]">Diperiksa</dt>
              <dd className="font-bold">{status ? formatWaktu(status.waktu) : "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="pixel-panel lg:col-span-7" data-tone="mint" aria-labelledby="heading-riwayat-uptime">
          <PixelBar icon={Activity}>
            <h2 id="heading-riwayat-uptime" className="pixel-panel-title">Riwayat uptime</h2>
          </PixelBar>
          <div className="pixel-content space-y-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Rentang riwayat">
              {WINDOWS.map((option) => (
                <button
                  key={option.hours}
                  type="button"
                  aria-pressed={hours === option.hours}
                  onClick={() => {
                    setHours(option.hours);
                    void readServerHealth(option.hours).then(setHistory);
                  }}
                  className="pixel-chip"
                >
                  {option.label}
                </button>
              ))}
            </div>

            {summaries.length === 0 ? (
              <p className="text-sm text-muted">
                Belum ada sampel pada rentang ini. Heartbeat database berjalan tiap 5 menit;
                layanan lain dicatat saat panel ini dibuka.
              </p>
            ) : (
              <ul className="space-y-3">
                {summaries.map((summary) => {
                  const percent = summary.total
                    ? Math.round(((summary.total - summary.gagal) / summary.total) * 1000) / 10
                    : 0;
                  return (
                    <li key={summary.layanan}>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                        <span>{SERVICE_LABELS[summary.layanan]}</span>
                        <span>
                          {percent}% sehat · {summary.total} sampel
                          {summary.latensi_rata !== null ? ` · ${summary.latensi_rata} ms` : ""}
                        </span>
                      </div>
                      <div
                        className="pixel-meter mt-1.5"
                        role="progressbar"
                        aria-label={`Uptime ${SERVICE_LABELS[summary.layanan]}`}
                        aria-valuenow={percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <span style={{ width: `${percent}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {samples.length > 0 && (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#3B4E73]">Sampel terbaru</h3>
                <ul className="mt-2 divide-y divide-[#0B1938]/10 text-xs">
                  {samples.map((sample, index) => (
                    <li key={`${sample.waktu}-${sample.layanan}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                      <span className="font-semibold">
                        <span
                          aria-hidden="true"
                          className={`mr-1.5 inline-block h-2 w-2 rounded-full ${sample.ok ? "bg-[#1F9D74]" : "bg-[#D64545]"}`}
                        />
                        {SERVICE_LABELS[sample.layanan]} · {sample.ok ? "normal" : "gagal"}
                      </span>
                      <span className="text-[#3B4E73]">
                        {formatWaktu(sample.waktu)}
                        {sample.latensi_ms !== null ? ` · ${sample.latensi_ms} ms` : ""}
                        {` · ${sample.sumber}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
