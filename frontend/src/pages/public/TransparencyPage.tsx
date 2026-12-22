import { useEffect, useRef, useState } from "react";
import { Calculator, ChartNoAxesCombined, Download, FileText, Lock, Wallet, X } from "lucide-react";
import transparencyArt from "@/assets/kartu-transparansi.webp";
import { BudgetApprovalBadge, DataStateView } from "@/components/shared/DataStateView";
import { PixelBar, PixelIntro } from "@/components/shared/PixelPanels";
import { formatRupiah, formatTanggal } from "@/lib/utils";
import { useHimakalaStore } from "@/services/himakala-store";
import type { Dokumen } from "@/types/entities";

function downloadSummary(doc: Dokumen) {
  const lines = [
    doc.judul,
    `Nomor: ${doc.nomor_dokumen}`,
    `Kategori: ${doc.kategori}`,
    `Diunggah: ${formatTanggal(doc.tanggal_unggah)}`,
    "",
    doc.ringkasan,
  ];
  const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${doc.kategori}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TransparencyPage({ onLogin }: { onLogin?: () => void }) {
  const { activePeriod, publishedProkers, budgets, documents, currentUser, dataView } = useHimakalaStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDocCategory, setSelectedDocCategory] = useState("all");
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const dialogTrigger = useRef<HTMLButtonElement | null>(null);
  const documentDialog = useRef<HTMLDialogElement>(null);

  const periodProkers = publishedProkers.filter((program) => program.id_periode === activePeriod.id);
  const visibleBudgets = budgets.filter((budget) => (
    periodProkers.some((program) => program.id === budget.id_proker) &&
    (currentUser ? true : budget.status_persetujuan === "disetujui")
  ));

  const approvedBudgets = visibleBudgets.filter((budget) => budget.status_persetujuan === "disetujui");
  const totalRencana = approvedBudgets.reduce((sum, budget) => sum + budget.rencana, 0);
  const totalRealisasi = approvedBudgets.reduce((sum, budget) => sum + budget.realisasi, 0);
  const budgetView = dataView("periode", "published_proker", "anggaran");
  const totals = [
    { label: "Rencana kas", amount: totalRencana, icon: Calculator, tone: "amber" },
    { label: "Realisasi terpakai", amount: totalRealisasi, icon: ChartNoAxesCombined, tone: "sky" },
    { label: "Sisa anggaran", amount: totalRencana - totalRealisasi, icon: Wallet, tone: "mint" },
  ];

  const query = searchQuery.trim().toLowerCase();
  const hasFilters = Boolean(query) || selectedDocCategory !== "all";
  // Dokumen resmi hanya untuk anggota HIMAKALA yang sudah masuk.
  const visibleDocuments = documents.filter((doc) => (
    Boolean(currentUser) &&
    doc.id_periode === activePeriod.id &&
    (selectedDocCategory === "all" || doc.kategori === selectedDocCategory) &&
    (!query || doc.judul.toLowerCase().includes(query))
  ));
  const selectedDoc = visibleDocuments.find((doc) => doc.id === selectedDocId);

  useEffect(() => {
    const dialog = documentDialog.current;
    if (!dialog) return;
    if (selectedDoc && !dialog.open) dialog.showModal();
    if (!selectedDoc && dialog.open) dialog.close();
  }, [selectedDoc]);

  if (!currentUser) {
    return (
      <div className="pixel-page pixel-page-transparency space-y-7">
        <PixelIntro
          title="Transparansi kas & dokumen"
          description="Halaman ini khusus anggota HIMAKALA yang sudah terdaftar dan masuk."
          image={transparencyArt}
        />
        <section
          aria-labelledby="heading-transparansi-terkunci"
          className="pixel-panel pixel-arrive mx-auto w-full max-w-xl"
          data-tone="amber"
        >
          <PixelBar icon={Lock}>
            <h2 id="heading-transparansi-terkunci" className="pixel-panel-title">Khusus anggota HIMAKALA</h2>
          </PixelBar>
          <div className="pixel-content text-center">
            <Lock className="mx-auto h-7 w-7 text-[#0B1938]" aria-hidden="true" />
            <p className="mt-3 text-sm text-muted">
              Rincian kas, anggaran, dan dokumen resmi hanya dapat dibuka oleh
              anggota HIMAKALA yang sudah masuk.
            </p>
            {onLogin && (
              <button type="button" onClick={onLogin} className="pixel-action mt-4">
                Masuk sebagai anggota
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="pixel-page pixel-page-transparency space-y-7">
      <PixelIntro
        title="Transparansi kas & dokumen"
        description={`Lihat rencana dan realisasi anggaran, serta temukan dokumen resmi periode ${activePeriod.nama}.`}
        image={transparencyArt}
      />

      {budgetView.state === "normal" && (
        <div className="pixel-grid" aria-label="Ringkasan kas yang disetujui" role="group">
          {totals.map(({ label, amount, icon, tone }) => (
            <article key={label} className="pixel-panel" data-tone={tone}>
              <PixelBar icon={icon}><h2>{label}</h2></PixelBar>
              <p className="pixel-card-body pixel-panel-title tabular-nums">{formatRupiah(amount)}</p>
            </article>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section aria-labelledby="heading-rincian-kas" className="pixel-panel pixel-arrive lg:col-span-7">
          <PixelBar icon={ChartNoAxesCombined}>
            <h2 id="heading-rincian-kas" className="pixel-panel-title">Rencana vs realisasi per proker</h2>
          </PixelBar>
          <div className="pixel-content">
            <DataStateView
              {...budgetView}
              isEmpty={visibleBudgets.length === 0}
              emptyTitle="Belum ada anggaran"
              emptyDescription="Rincian anggaran akan muncul saat tersedia untuk akses Anda."
            >
              <div className="space-y-4 divide-y divide-ink/15">
                {visibleBudgets.map((budget) => {
                  const program = periodProkers.find((entry) => entry.id === budget.id_proker);
                  const title = program?.judul ?? "Program kerja";
                  const percent = budget.rencana > 0 ? Math.round(budget.realisasi / budget.rencana * 100) : 0;
                  const meterValue = Math.max(0, Math.min(100, percent));
                  return (
                    <article key={budget.id} className="space-y-2.5 pt-4 first:pt-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-semibold">{title}</h3>
                        <BudgetApprovalBadge status={budget.status_persetujuan} />
                      </div>
                      <p className="text-sm text-muted">
                        <strong className="text-ink">{formatRupiah(budget.realisasi)}</strong> dari {formatRupiah(budget.rencana)}
                      </p>
                      <div
                        className="pixel-meter"
                        role="progressbar"
                        aria-label={`Realisasi anggaran ${title}`}
                        aria-valuenow={meterValue}
                        aria-valuetext={budget.rencana > 0 ? `${percent}% dari rencana` : "Belum ada nominal rencana"}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <span style={{ width: `${meterValue}%` }} />
                      </div>
                    </article>
                  );
                })}
              </div>
            </DataStateView>
          </div>
        </section>

        <section aria-labelledby="heading-dokumen" className="pixel-panel pixel-arrive lg:col-span-5" data-tone="amber">
          <PixelBar icon={FileText}><h2 id="heading-dokumen" className="pixel-panel-title">Dokumen resmi</h2></PixelBar>
          <div className="pixel-content">
            <div className="flex flex-wrap gap-2.5">
              <input
                aria-label="Cari dokumen"
                type="search"
                placeholder="Cari dokumen"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="portal-search pixel-search min-w-0 flex-1 basis-40"
              />
              <select
                aria-label="Filter kategori dokumen"
                value={selectedDocCategory}
                onChange={(event) => setSelectedDocCategory(event.target.value)}
                className="pixel-chip"
              >
                <option value="all">Semua kategori</option>
                <option value="AD_ART">AD/ART</option>
                <option value="SK">SK</option>
                <option value="LPJ">LPJ</option>
                <option value="NOTULEN">Notulen</option>
                <option value="SOP_PEDOMAN">SOP/Pedoman</option>
              </select>
            </div>

            <DataStateView
              {...dataView("periode", "dokumen")}
              isEmpty={visibleDocuments.length === 0}
              emptyTitle="Belum ada dokumen"
              emptyDescription="Dokumen resmi yang dibagikan ke anggota akan muncul di sini."
              emptyContent={
                <p role="status" className="mt-4 text-sm text-muted">
                  {hasFilters ? "Tidak ada dokumen yang cocok dengan filter." : "Belum ada dokumen untuk periode ini."}
                </p>
              }
            >
              <div className="mt-4 divide-y divide-ink/15">
                {visibleDocuments.map((doc) => (
                  <article key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
                        <span>{doc.kategori}</span>
                        {doc.visibilitas === "internal" && (
                          <span className="inline-flex items-center gap-1"><Lock size={13} aria-hidden="true" /> Internal</span>
                        )}
                      </div>
                      <h3 className="mt-1 break-words font-semibold">{doc.judul}</h3>
                    </div>
                    <button type="button" onClick={(event) => {
                      dialogTrigger.current = event.currentTarget;
                      setSelectedDocId(doc.id);
                    }} className="pixel-action">
                      Lihat ringkasan
                    </button>
                  </article>
                ))}
              </div>
            </DataStateView>
          </div>
        </section>
      </div>

      <dialog
        ref={documentDialog}
        onClose={() => {
          setSelectedDocId(null);
          dialogTrigger.current?.focus({ preventScroll: true });
        }}
        aria-labelledby="modal-doc-title"
        className="portal-dialog pixel-reading-dialog max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        {selectedDoc && (
          <>
            <PixelBar icon={FileText}>{selectedDoc.kategori}</PixelBar>
            <div className="pixel-content">
              <div className="flex items-start justify-between gap-4">
                <h2 id="modal-doc-title" className="pixel-heading break-words">{selectedDoc.judul}</h2>
                <button type="button" onClick={() => documentDialog.current?.close()} aria-label="Tutup" className="portal-icon-button shrink-0">
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <p className="mt-2 text-sm text-muted">
                No. {selectedDoc.nomor_dokumen} · <time dateTime={selectedDoc.tanggal_unggah}>{formatTanggal(selectedDoc.tanggal_unggah)}</time>
              </p>
              {selectedDoc.ringkasan && <p className="mt-4 whitespace-pre-wrap break-words">{selectedDoc.ringkasan}</p>}
              <div className="mt-5 flex justify-end">
                <button type="button" onClick={() => downloadSummary(selectedDoc)} className="pixel-action">
                  <Download size={16} aria-hidden="true" /> Unduh ringkasan TXT
                </button>
              </div>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
