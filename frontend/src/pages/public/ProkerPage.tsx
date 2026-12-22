import React, { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, Calendar as CalendarIcon, Info, LayoutGrid, List } from "lucide-react";
import prokerArt from "@/assets/kartu-proker.webp";
import { PixelBar, PixelIntro } from "@/components/shared/PixelPanels";
import {
  DataStateView,
  InitialAvatar,
  ProkerStatusBadge,
} from "@/components/shared/DataStateView";
import {
  formatRupiah,
  formatTanggal,
} from "@/lib/utils";
import { useHimakalaStore } from "@/services/himakala-store";

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-[#3B4E73]">{label}</dt>
      <dd className="mt-0.5 font-bold text-[#0B1938]">{children}</dd>
    </div>
  );
}

export function ProkerPage() {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const {
    activePeriod,
    divisions,
    publishedProkers,
    budgets,
    dataView,
    isKepengurusan,
  } = useHimakalaStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDivisi, setSelectedDivisi] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"cards" | "calendar">("cards");
  const currentSlug = useRef(slug);
  currentSlug.current = slug;

  const approvedProkers = publishedProkers.filter(
    (p) => p.id_periode === activePeriod.id && p.status_izin === "disetujui"
  );

  const programView = dataView("periode", "published_proker", "divisi");
  if (slug) {
    if (programView.state === "loading" || programView.state === "error") {
      return (
        <div className="pixel-page">
          <DataStateView {...programView} emptyTitle="Proker tidak ditemukan" emptyDescription="Program kerja ini belum tersedia.">
            {null}
          </DataStateView>
        </div>
      );
    }
    const detail = approvedProkers.find((p) => p.slug === slug);
    if (!detail) {
      return (
        <div className="pixel-page">
          <div className="pixel-panel pixel-content pixel-arrive text-center">
            <h1 className="pixel-heading">
              Proker tidak ditemukan
            </h1>
            <Link
              to="/proker"
              className="pixel-action mt-4 self-center"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Kembali
            </Link>
          </div>
        </div>
      );
    }

    const divisi = divisions.find((d) => d.id === detail.id_divisi);
    const budget = budgets.find(
      (b) =>
        b.id_proker === detail.id && b.status_persetujuan === "disetujui"
    );
    return (
      <div className="pixel-page space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/proker"
            className="pixel-action"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Semua proker
          </Link>
          <ProkerStatusBadge status={detail.status} />
        </div>

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <article className="pixel-panel pixel-arrive lg:col-span-8" data-tone={divisi?.warna_kartu}>
            <PixelBar icon={CalendarIcon}>{divisi?.nama ?? "Program kerja"}</PixelBar>
            <div className="pixel-content">
              <h1 className="pixel-heading mt-1 text-2xl leading-tight sm:text-4xl">
                {detail.judul}
              </h1>

              <section className="mt-6" aria-labelledby="judul-deskripsi-proker">
                <h2 id="judul-deskripsi-proker" className="pixel-heading text-lg">
                  Deskripsi
                </h2>
                <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed text-ink">
                  {detail.deskripsi || "Belum ada deskripsi untuk program kerja ini."}
                </p>
              </section>

              {detail.tujuan && (
                <section className="mt-5" aria-labelledby="judul-tujuan-proker">
                  <h2 id="judul-tujuan-proker" className="pixel-heading text-lg">
                    Tujuan
                  </h2>
                  <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed text-ink">
                    {detail.tujuan}
                  </p>
                </section>
              )}

              {detail.target_peserta && (
                <section className="mt-5" aria-labelledby="judul-target-proker">
                  <h2 id="judul-target-proker" className="pixel-heading text-lg">
                    Target peserta
                  </h2>
                  <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed text-ink">
                    {detail.target_peserta}
                  </p>
                </section>
              )}

              {detail.hasil_kegiatan && (
                <section className="mt-5" aria-labelledby="judul-hasil-proker">
                  <h2 id="judul-hasil-proker" className="pixel-heading text-lg">
                    Hasil kegiatan
                  </h2>
                  <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed text-ink">
                    {detail.hasil_kegiatan}
                  </p>
                </section>
              )}
            </div>
          </article>

          <aside className="pixel-panel pixel-arrive lg:col-span-4" data-tone="amber">
            <PixelBar icon={Info}>Informasi kegiatan</PixelBar>
            <dl className="pixel-content space-y-4 text-sm">
              <InfoRow label="PIC">{detail.pic}</InfoRow>
              <InfoRow label="Pelaksanaan">
                {formatTanggal(detail.tanggal_mulai)} – {formatTanggal(detail.tanggal_selesai)}
              </InfoRow>
              <InfoRow label="Divisi">{divisi?.nama ?? "HIMAKALA"}</InfoRow>
              <InfoRow label="Realisasi kas">
                <span className="text-[#026E9C]">
                  {budget ? formatRupiah(budget.realisasi) : "Rp 0"}
                </span>
              </InfoRow>
              <InfoRow label="Terakhir diperbarui">
                {formatTanggal(detail.terakhir_diperbarui)}
              </InfoRow>
            </dl>
          </aside>
        </div>
      </div>
    );
  }

  const hasFilters = selectedDivisi !== "all" || selectedStatus !== "all" || Boolean(searchQuery.trim());
  const filtered = approvedProkers.filter((p) => {
    const matchDiv = selectedDivisi === "all" || p.id_divisi === selectedDivisi;
    const matchStatus = selectedStatus === "all" || p.status === selectedStatus;
    const q = searchQuery.trim().toLowerCase();
    const matchQuery =
      !q ||
      p.judul.toLowerCase().includes(q) ||
      p.pic.toLowerCase().includes(q);
    return matchDiv && matchStatus && matchQuery;
  });

  return (
    <div className="pixel-page space-y-7">
      <PixelIntro
        title="Katalog program kerja"
        description="Cari kegiatan per divisi atau lihat jadwal di linimasa."
        image={prokerArt}
      />

      <div className="pixel-toolbar pixel-arrive">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            aria-label="Cari program kerja"
            type="search"
            placeholder="Cari program kerja"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="portal-search pixel-search w-full flex-1 basis-52"
          />
          <select
            aria-label="Filter status proker"
            value={selectedStatus}
            onChange={(event) => setSelectedStatus(event.target.value)}
            className="pixel-chip"
          >
            <option value="all">Semua status</option>
            <option value="direncanakan">Direncanakan</option>
            <option value="berjalan">Berjalan</option>
            <option value="selesai">Selesai</option>
          </select>
          <div className="pixel-filters" role="group" aria-label="Tampilan program kerja">
            <button type="button" onClick={() => setViewMode("cards")} aria-pressed={viewMode === "cards"} className="pixel-chip inline-flex items-center gap-1.5">
              <LayoutGrid size={16} aria-hidden="true" /> Kartu
            </button>
            <button type="button" onClick={() => setViewMode("calendar")} aria-pressed={viewMode === "calendar"} className="pixel-chip inline-flex items-center gap-1.5">
              <List size={16} aria-hidden="true" /> Linimasa
            </button>
          </div>
        </div>
        <div className="pixel-filters" role="group" aria-label="Filter divisi">
          <button type="button" aria-pressed={selectedDivisi === "all"} onClick={() => setSelectedDivisi("all")} className="pixel-chip">
            Semua ({approvedProkers.length})
          </button>
          {divisions.map((division) => (
            <button key={division.id} type="button" aria-pressed={selectedDivisi === division.id} onClick={() => setSelectedDivisi(division.id)} className="pixel-chip">
              {division.nama}
            </button>
          ))}
        </div>
      </div>

      <DataStateView
        {...programView}
        isEmpty={filtered.length === 0}
        emptyTitle={hasFilters ? "Tidak ada program yang cocok" : "Belum ada program kerja"}
        emptyDescription={
          hasFilters
            ? "Coba kata kunci lain atau ubah filter."
            : "Program yang sudah dipublikasikan akan muncul di sini."
        }
        emptyActionLabel={hasFilters ? "Hapus filter" : isKepengurusan ? "Kelola program kerja" : undefined}
        onEmptyAction={
          !hasFilters && isKepengurusan ? () => navigate("/admin?tab=proker") : undefined
        }
        onResetState={hasFilters ? () => {
          setSearchQuery("");
          setSelectedDivisi("all");
          setSelectedStatus("all");
        } : undefined}
      >
        {viewMode === "cards" ? (
          <div className="pixel-grid">
            {filtered.map((item) => {
              const division = divisions.find((entry) => entry.id === item.id_divisi);
              return (
                <article key={item.id} className="pixel-panel pixel-card" data-tone={division?.warna_kartu}>
                  <PixelBar icon={CalendarIcon}>{division?.nama ?? "Program kerja"}</PixelBar>
                  <div className="pixel-card-visual">
                    <time dateTime={item.tanggal_mulai} className="font-bold">{formatTanggal(item.tanggal_mulai)}</time>
                    <ProkerStatusBadge status={item.status} />
                  </div>
                  <div className="pixel-card-body">
                    <h2 className="pixel-panel-title">{item.judul}</h2>
                    {(item.deskripsi || item.tujuan) && (
                      <p className="mt-2 line-clamp-3 text-sm text-muted">
                        {item.deskripsi || item.tujuan}
                      </p>
                    )}
                    <div className="mt-auto w-full">
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <InitialAvatar name={item.pic} bg="bg-white" />
                          <span className="text-sm font-semibold">{item.pic.split(" ")[0]}</span>
                        </div>
                        <Link to={`/proker/${item.slug}`} className="pixel-action">
                          Detail <ArrowUpRight size={16} aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="pixel-panel pixel-arrive">
            <PixelBar icon={List}>Linimasa kegiatan</PixelBar>
            <div className="pixel-content">
              <div className="divide-y divide-[#0B1938]/10">
                {filtered.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <Link
                        to={`/proker/${item.slug}`}
                        className="font-display text-sm font-bold text-[#0B1938] hover:text-[#026E9C]"
                      >
                        {item.judul}
                      </Link>
                      <p className="text-xs text-[#3B4E73]">
                        {formatTanggal(item.tanggal_mulai)} · {item.pic}
                      </p>
                      {(item.deskripsi || item.tujuan) && (
                        <p className="mt-1 line-clamp-2 max-w-prose text-xs text-muted">
                          {item.deskripsi || item.tujuan}
                        </p>
                      )}
                    </div>
                    <ProkerStatusBadge status={item.status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </DataStateView>
    </div>
  );
}
