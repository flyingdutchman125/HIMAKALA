import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { DataStateView } from "@/components/shared/DataStateView";
import { PixelBar } from "@/components/shared/PixelPanels";
import { getRoleLabel } from "@/lib/utils";
import { MenuConfigPanel } from "@/pages/admin/MenuConfigPanel";
import { ServerStatusPanel } from "@/pages/admin/ServerStatusPanel";
import { useHimakalaStore } from "@/services/himakala-store";

const fieldClass = "mt-1 w-full min-h-[44px] rounded-xl bg-[#F5F8FC] px-3 py-2 text-sm ink-border";

const WEB_ADMIN_TABS = [
  "pengaturan-web",
  "status-server",
  "kelola-menu",
  "angkat-ketua",
  "log-web",
] as const;
type WebAdminTab = typeof WEB_ADMIN_TABS[number];

export function WebAdminPanel() {
  const { webSettings, chairCandidates, webAdminLog, saveWebSettings, appointChair, dataView, isMenuActive } = useHimakalaStore();
  const [params] = useSearchParams();
  const requestedTab = params.get("tab") as WebAdminTab | null;
  const activeTab =
    requestedTab && WEB_ADMIN_TABS.includes(requestedTab) && isMenuActive(`admin:${requestedTab}`)
      ? requestedTab
      : WEB_ADMIN_TABS.find((tab) => isMenuActive(`admin:${tab}`)) ?? "pengaturan-web";
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [announcementDraft, setAnnouncementDraft] = useState<string | null>(null);
  const [targetId, setTargetId] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; ok: boolean } | null>(null);
  const candidate = chairCandidates.find((person) => person.id === targetId);
  const settings = {
    nama_portal: nameDraft ?? webSettings.nama_portal,
    pengumuman: announcementDraft ?? webSettings.pengumuman,
  };

  return (
    <div className="pixel-page pixel-admin space-y-6">
      <section className="pixel-panel pixel-arrive" aria-labelledby="web-admin-heading">
        <PixelBar icon={ShieldCheck}>Admin Web</PixelBar>
        <div className="pixel-content">
          <h1 id="web-admin-heading" className="pixel-heading">Panel Admin Web</h1>
        </div>
      </section>

      {feedback && (
        <p role={feedback.ok ? "status" : "alert"} className="ink-card bg-white p-3 text-sm font-semibold">
          {feedback.message}
        </p>
      )}

      {activeTab === "status-server" ? (
        <ServerStatusPanel />
      ) : activeTab === "kelola-menu" ? (
        <MenuConfigPanel />
      ) : activeTab === "angkat-ketua" ? (
        <DataStateView {...dataView("chair_candidates")} isEmpty={chairCandidates.length === 0}
          emptyTitle="Belum ada calon Ketua" emptyDescription="Calon harus berstatus aktif, memiliki program studi, dan memiliki akun dengan email terkonfirmasi.">
          <form className="ink-card space-y-4 bg-white p-5" onSubmit={async (event) => {
            event.preventDefault();
            if (!candidate || !confirmed || pending) return;
            setPending(true);
            setFeedback(null);
            try {
              const ok = await appointChair(candidate.id);
              if (ok) {
                setTargetId("");
                setConfirmed(false);
              }
              setFeedback({ ok, message: ok ? `${candidate.nama} ditetapkan sebagai Ketua HIMAKALA.`
                : "Pengangkatan gagal. Periksa ulang calon dan periode aktif sebelum mencoba lagi." });
            } finally {
              setPending(false);
            }
          }}>
            <h2 className="font-display text-base font-bold">Angkat Ketua HIMAKALA</h2>
            <label className="block text-sm font-semibold" htmlFor="web-chair">Calon Ketua HIMAKALA</label>
            <select id="web-chair" className={fieldClass} value={candidate?.id ?? ""} required
              onChange={(event) => { setTargetId(event.target.value); setConfirmed(false); }}>
              <option value="" disabled>Pilih calon Ketua</option>
              {chairCandidates.map((person) => (
                <option key={person.id} value={person.id}>{person.nrp ? `${person.nrp} • ` : ""}{person.nama}</option>
              ))}
            </select>
            {candidate && <p className="text-sm [overflow-wrap:anywhere]">{candidate.nama} · {getRoleLabel(candidate.peran)}</p>}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={confirmed} disabled={!candidate}
                onChange={(event) => setConfirmed(event.target.checked)} />
              Saya mengonfirmasi pergantian Ketua. Ketua sebelumnya kembali menjadi anggota aktif jika akunnya masih aktif.
            </label>
            <button type="submit" className="pixel-action disabled:opacity-60" disabled={!candidate || !confirmed || pending}>
              {pending ? "Menetapkan…" : "Tetapkan Ketua HIMAKALA"}
            </button>
          </form>
        </DataStateView>
      ) : activeTab === "log-web" ? (
        <DataStateView {...dataView("web_admin_log")} isEmpty={webAdminLog.length === 0}
          emptyTitle="Belum ada aktivitas Admin Web" emptyDescription="Perubahan pengaturan dan pengangkatan Ketua akan tercatat di sini.">
          <section className="ink-card space-y-3 bg-white p-5">
            <h2 className="font-display text-base font-bold">Log Aktivitas</h2>
            <ul className="space-y-3">
              {webAdminLog.map((entry) => (
                <li key={entry.id} className="rounded-xl bg-[#F5F8FC] p-3 text-sm ink-border [overflow-wrap:anywhere]">
                  <p className="font-bold">{entry.aksi === "ANGKAT_KETUA" ? "Pengangkatan Ketua" : "Perubahan pengaturan web"}</p>
                  <p>{entry.objek}</p>
                  <p className="mt-1 text-xs text-muted">
                    {entry.nama_pengguna} · <time dateTime={entry.waktu}>{new Date(entry.waktu).toLocaleString("id-ID")}</time>
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </DataStateView>
      ) : (
        <DataStateView {...dataView("himakala_web_settings")} emptyTitle="Pengaturan belum tersedia" emptyDescription="Muat ulang pengaturan web.">
          <form className="ink-card space-y-4 bg-white p-5" onSubmit={async (event) => {
            event.preventDefault();
            if (pending || !settings.nama_portal.trim()) return;
            setPending(true);
            setFeedback(null);
            try {
              const ok = await saveWebSettings(settings);
              if (ok) { setNameDraft(null); setAnnouncementDraft(null); }
              setFeedback({ ok, message: ok ? "Pengaturan web tersimpan." : "Pengaturan belum tersimpan. Coba lagi." });
            } finally {
              setPending(false);
            }
          }}>
            <h2 className="font-display text-base font-bold">Pengaturan Web</h2>
            <label className="block text-sm font-semibold">
              Nama portal
              <input className={fieldClass} value={settings.nama_portal} required maxLength={60}
                onChange={(event) => setNameDraft(event.target.value)} />
            </label>
            <label className="block text-sm font-semibold">
              Pengumuman publik
              <textarea className={fieldClass} value={settings.pengumuman} rows={3} maxLength={300}
                placeholder="Kosongkan untuk menyembunyikan pengumuman"
                onChange={(event) => setAnnouncementDraft(event.target.value)} />
            </label>
            <button className="pixel-action disabled:opacity-60" disabled={pending || !settings.nama_portal.trim()} type="submit">
              {pending ? "Menyimpan…" : "Simpan Pengaturan"}
            </button>
          </form>
        </DataStateView>
      )}
    </div>
  );
}
