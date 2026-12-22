import { useEffect, useState } from "react";
import { ListChecks, Save } from "lucide-react";
import { PixelBar } from "@/components/shared/PixelPanels";
import { buildMenuRows, type MenuRow } from "@/lib/menu-config";
import { useHimakalaStore } from "@/services/himakala-store";

function MenuEditorList({
  title,
  rows,
  onChange,
}: {
  title: string;
  rows: MenuRow[];
  onChange: (key: string, patch: Partial<MenuRow>) => void;
}) {
  return (
    <section className="space-y-2.5">
      <h2 className="font-display text-base font-bold text-[#0B1938]">{title}</h2>
      {rows.map((row) => (
        <div
          key={row.key}
          className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#F5F8FC] p-3 ink-border"
        >
          <label className="flex min-h-[34px] items-center gap-2 text-xs font-bold text-[#0B1938]">
            <input
              type="checkbox"
              checked={row.aktif}
              disabled={row.alwaysActive}
              onChange={(event) => onChange(row.key, { aktif: event.target.checked })}
            />
            Aktif
          </label>
          <input
            type="text"
            aria-label={`Label menu ${row.key}`}
            value={row.label}
            maxLength={40}
            onChange={(event) => onChange(row.key, { label: event.target.value })}
            className="min-h-[36px] min-w-0 flex-1 basis-40 rounded-xl bg-white px-2.5 text-xs text-[#0B1938] ink-border"
          />
          <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#3B4E73]">
            Urutan
            <input
              type="number"
              min={0}
              max={999}
              aria-label={`Urutan menu ${row.key}`}
              value={row.urutan}
              onChange={(event) =>
                onChange(row.key, { urutan: Math.max(0, Math.min(999, Number(event.target.value) || 0)) })
              }
              className="w-20 min-h-[36px] rounded-xl bg-white px-2 text-xs text-[#0B1938] ink-border"
            />
          </label>
          <span className="text-[11px] text-[#3B4E73] [overflow-wrap:anywhere]">
            {row.key}
            {row.alwaysActive ? " · wajib aktif" : ""}
          </span>
        </div>
      ))}
    </section>
  );
}

export function MenuConfigPanel() {
  const { menuConfig, saveMenuConfig } = useHimakalaStore();
  const [rows, setRows] = useState<MenuRow[]>(() => buildMenuRows(menuConfig));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    setRows(buildMenuRows(menuConfig));
  }, [menuConfig]);

  function update(key: string, patch: Partial<MenuRow>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    setFeedback(null);
  }

  async function save() {
    if (saving) return;
    const invalid = rows.find(
      (row) => !row.label.trim() || !Number.isInteger(row.urutan) || row.urutan < 0 || row.urutan > 999,
    );
    if (invalid) {
      setFeedback({ ok: false, message: "Label wajib diisi dan urutan harus bilangan 0–999." });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const ok = await saveMenuConfig(
        rows.map((row) => ({
          key: row.key,
          label: row.label.trim(),
          aktif: row.alwaysActive ? true : row.aktif,
          urutan: row.urutan,
        })),
      );
      setFeedback(
        ok
          ? { ok: true, message: "Konfigurasi menu tersimpan." }
          : { ok: false, message: "Konfigurasi menu belum tersimpan. Periksa akses Admin Web." },
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="pixel-panel" aria-labelledby="heading-kelola-menu">
      <PixelBar icon={ListChecks}>
        <h2 id="heading-kelola-menu" className="pixel-panel-title">Kelola menu</h2>
      </PixelBar>
      <div className="pixel-content space-y-5">
        <p className="text-sm text-muted">
          Atur menu yang tampil di navigasi. Menonaktifkan menu juga menutup akses
          URL-nya. Menu admin hanya dapat dibaca Admin Web.
        </p>

        {feedback && (
          <p
            role={feedback.ok ? "status" : "alert"}
            className={`rounded-xl p-2.5 text-xs font-bold text-[#0B1938] ${feedback.ok ? "bg-[#CCF2EA]" : "bg-[#FEE2E2]"}`}
          >
            {feedback.message}
          </p>
        )}

        <MenuEditorList
          title="Menu publik"
          rows={rows.filter((row) => row.scope === "publik")}
          onChange={update}
        />
        <MenuEditorList
          title="Menu admin"
          rows={rows.filter((row) => row.scope === "admin")}
          onChange={update}
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="pixel-action disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? "Menyimpan…" : "Simpan menu"}
          </button>
        </div>
      </div>
    </section>
  );
}
