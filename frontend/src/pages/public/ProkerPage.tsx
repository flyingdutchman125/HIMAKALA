import React, { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, Calendar as CalendarIcon, LayoutGrid, List, Ticket } from "lucide-react";
import { useConfirmedSubmission } from "@/hooks/use-confirmed-submission";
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
import type { ProdiLamongan } from "@/types/entities";

export function ProkerPage() {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const {
    activePeriod,
    divisions,
    prokers,
    budgets,
    registrations,
    registerForProker,
    isCloudConnected,
    dataView,
    isKepengurusan,
  } = useHimakalaStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDivisi, setSelectedDivisi] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"cards" | "calendar">("cards");

  const [regNama, setRegNama] = useState("");
  const [regNrp, setRegNrp] = useState("");
  const [regProdi, setRegProdi] = useState<ProdiLamongan>("Teknik Informatika");
  const [regPeran, setRegPeran] = useState<"Peserta" | "Panitia">("Peserta");
  const [regKontak, setRegKontak] = useState("");
  const [regError, setRegError] = useState("");
  const [regSuccess, setRegSuccess] = useState("");
  const { saving: isRegistering, save: saveRegistration } = useConfirmedSubmission();
  const currentSlug = useRef(slug);
  currentSlug.current = slug;

  const approvedProkers = prokers.filter(
    (p) => p.id_periode === activePeriod.id && p.status_izin === "disetujui"
  );

  const programView = dataView("periode", "proker", "divisi");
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
    const prokerRegistrations = registrations.filter(
      (r) => r.id_proker === detail.id
    );

    async function handleRegistrationSubmit(e: React.FormEvent) {
      e.preventDefault();
      if (isRegistering) return;
      setRegError("");
      setRegSuccess("");

      if (regNama.trim().length < 3 || regNrp.trim().length < 6 || !regKontak.trim()) {
        setRegError("Lengkapi Nama, NRP, dan Kontak aktif.");
        return;
      }

      const result = await saveRegistration({
        id_proker: detail!.id,
        nama: regNama.trim(),
        nrp: regNrp.trim(),
        prodi: regProdi,
        peran_dipilih: regPeran,
        kontak: regKontak.trim(),
        alasan: "Pendaftaran kegiatan",
      }, registerForProker);

      if (!result || currentSlug.current !== slug) return;
      if (!result.ok) {
        setRegError(result.error);
        return;
      }

      setRegSuccess(isCloudConnected
        ? `Pendaftaran sebagai ${result.data.peran_dipilih} sudah tersimpan.`
        : "Pendaftaran kegiatan tersimpan di browser ini (mode lokal).");
      setRegNama("");
      setRegNrp("");
      setRegKontak("");
    }

    return (
      <div className="pixel-page space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/proker"
            className="pixel-action"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Semua proker
          </Link>
          <ProkerStatusBadge status={detail.status} />
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="pixel-panel pixel-arrive lg:col-span-8" data-tone={divisi?.warna_kartu}>
            <PixelBar icon={CalendarIcon}>{divisi?.nama ?? "Program kerja"}</PixelBar>
            <div className="pixel-content">
              <h1 className="portal-page-title mt-3">
                {detail.judul}
              </h1>
              <p className="mt-4 whitespace-pre-wrap break-words leading-relaxed text-ink">
                {detail.deskripsi || detail.tujuan}
              </p>

              <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-white p-4 text-xs ink-border sm:grid-cols-4">
                <div>
                  <span className="text-[#3B4E73]">PIC</span>
                  <p className="mt-0.5 font-bold text-[#0B1938]">{detail.pic}</p>
                </div>
                <div>
                  <span className="text-[#3B4E73]">Jadwal</span>
                  <p className="mt-0.5 font-bold text-[#0B1938]">
                    {formatTanggal(detail.tanggal_mulai)}
                  </p>
                </div>
                <div>
                  <span className="text-[#3B4E73]">Progres</span>
                  <p className="mt-0.5 font-bold text-[#0B1938]">
                    {detail.tahap_selesai}/{detail.total_tahap} tahap ({detail.progres}%)
                  </p>
                </div>
                <div>
                  <span className="text-[#3B4E73]">Realisasi Kas</span>
                  <p className="mt-0.5 font-bold text-[#026E9C]">
                    {budget ? formatRupiah(budget.realisasi) : "Rp 0"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <aside className="pixel-panel pixel-arrive lg:col-span-4" data-tone="amber">
            <PixelBar icon={Ticket}>Daftar kegiatan ({prokerRegistrations.length})</PixelBar>

            <form onSubmit={handleRegistrationSubmit} aria-busy={isRegistering} aria-describedby={regError ? "event-registration-error" : undefined} className="pixel-form">
              <fieldset disabled={isRegistering} className="min-w-0 space-y-3">
                <div>
                  <label htmlFor="reg-nama" className="block text-xs font-semibold">
                    Nama Lengkap
                  </label>
                  <input
                    id="reg-nama"
                    type="text"
                    value={regNama}
                    onChange={(e) => setRegNama(e.target.value)}
                    placeholder="Nama Anda"
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-white px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="reg-nrp" className="block text-xs font-semibold">
                      NRP
                    </label>
                    <input
                      id="reg-nrp"
                      type="text"
                      value={regNrp}
                      onChange={(e) => setRegNrp(e.target.value)}
                      placeholder="31255000XX"
                      className="mt-1 w-full min-h-[40px] rounded-xl bg-white px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-peran" className="block text-xs font-semibold">
                      Peran
                    </label>
                    <select
                      id="reg-peran"
                      value={regPeran}
                      onChange={(e) =>
                        setRegPeran(e.target.value as "Peserta" | "Panitia")
                      }
                      className="mt-1 w-full min-h-[40px] rounded-xl bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                    >
                      <option value="Peserta">Peserta</option>
                      <option value="Panitia">Panitia</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-prodi" className="block text-xs font-semibold">
                    Program Studi
                  </label>
                  <select
                    id="reg-prodi"
                    value={regProdi}
                    onChange={(e) => setRegProdi(e.target.value as ProdiLamongan)}
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                  >
                    <option value="Teknik Informatika">Teknik Informatika</option>
                    <option value="Multimedia Broadcasting">
                      Multimedia Broadcasting
                    </option>
                  </select>
                </div>

                <div>
                  <label htmlFor="reg-kontak" className="block text-xs font-semibold">
                    Kontak Email / WA
                  </label>
                  <input
                    id="reg-kontak"
                    type="text"
                    value={regKontak}
                    onChange={(e) => setRegKontak(e.target.value)}
                    placeholder="email@student.pens.ac.id"
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-white px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                  />
                </div>

                {regError && (
                  <p id="event-registration-error" role="alert" className="rounded-lg bg-[#FEE2E2] p-2 text-xs font-bold text-[#0B1938]">
                    {regError}
                  </p>
                )}
                {regSuccess && (
                  <p role="status" aria-atomic="true" className="rounded-lg bg-[#CCF2EA] p-2 text-xs font-bold text-[#0B1938]">
                    {regSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  className="pixel-action w-full"
                >
                  {isRegistering ? "Menyimpan pendaftaran…" : "Daftar Sekarang"}
                </button>
              </fieldset>
            </form>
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
        description="Cari kegiatan per divisi, cek progresnya, atau lihat jadwal di linimasa."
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
                    <div className="mt-auto w-full">
                      <div className="mb-1.5 flex justify-between gap-2 text-sm font-semibold">
                        <span>Progres</span><span>{item.tahap_selesai}/{item.total_tahap} tahap</span>
                      </div>
                      <div className="pixel-meter" role="progressbar" aria-label={`Progres ${item.judul}`} aria-valuenow={item.progres} aria-valuemin={0} aria-valuemax={100}>
                        <span style={{ width: `${item.progres}%` }} />
                      </div>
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
