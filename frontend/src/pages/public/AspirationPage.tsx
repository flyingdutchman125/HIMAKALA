import React, { useState } from "react";
import { Copy, MessageSquare, Search, Ticket } from "lucide-react";
import { useConfirmedSubmission } from "@/hooks/use-confirmed-submission";
import aspirationArt from "@/assets/kartu-aspirasi.webp";
import { PixelBar, PixelIntro } from "@/components/shared/PixelPanels";
import { AspirationStatusBadge, DataStateView } from "@/components/shared/DataStateView";
import { formatTanggal } from "@/lib/utils";
import { useHimakalaStore } from "@/services/himakala-store";
import type { Aspirasi } from "@/types/entities";

const shortMessageError = "Isi aspirasi minimal 15 karakter.";

export function AspirationPage() {
  const { submitAspiration, trackAspiration } = useHimakalaStore();
  const { saving, save } = useConfirmedSubmission();

  const [kategori, setKategori] = useState("Akademik & Organisasi");
  const [isi, setIsi] = useState("");
  const [anonim, setAnonim] = useState(true);
  const [namaPengirim, setNamaPengirim] = useState("");
  const [formError, setFormError] = useState("");
  type TrackedTicket = Pick<Aspirasi, "nomor_pelacakan" | "status" | "tanggal_kirim" | "tanggapan">;
  const [createdTicket, setCreatedTicket] = useState<TrackedTicket | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [trackingInput, setTrackingInput] = useState("");
  const [trackedResult, setTrackedResult] = useState<TrackedTicket | null>(null);
  const [searchedTicket, setSearchedTicket] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [trackingError, setTrackingError] = useState("");

  async function handleSubmitAspiration(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setFormError("");
    setCreatedTicket(null);
    if (isi.trim().length < 15) {
      setFormError(shortMessageError);
      return;
    }
    const result = await save({
      kategori,
      isi,
      anonim,
      nama_pengirim: anonim ? undefined : namaPengirim,
    }, submitAspiration);
    if (!result) return;
    if (!result.ok) {
      setFormError(result.error);
      return;
    }

    const created = result.data;
    setCreatedTicket(created);
    setCopiedCode(false);
    setSearchedTicket(true);
    setTrackingInput(created.nomor_pelacakan);
    setTrackedResult(created);
    setIsi("");
  }

  async function searchTicket(code: string) {
    if (tracking) return;
    setTrackedResult(null);
    setTrackingError("");
    setSearchedTicket(true);
    setTracking(true);
    try {
      const result = await trackAspiration(code);
      if (result.ok) setTrackedResult(result.data);
      else setTrackingError(result.error);
    } catch {
      setTrackingError("Gagal memeriksa tiket. Coba lagi.");
    } finally {
      setTracking(false);
    }
  }

  function handleSearchTicket(e: React.FormEvent) {
    e.preventDefault();
    void searchTicket(trackingInput.trim());
  }

  return (
    <div className="pixel-page pixel-page-aspiration space-y-7">
      <PixelIntro
        title="Aspirasi mahasiswa"
        description="Sampaikan saran ke pengurus. Simpan kode tiket untuk melihat status dan balasannya."
        image={aspirationArt}
      />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <section aria-labelledby="heading-kirim-aspirasi" className="pixel-panel pixel-arrive lg:col-span-7">
          <PixelBar icon={MessageSquare}><h2 id="heading-kirim-aspirasi" className="pixel-panel-title">Kirim aspirasi</h2></PixelBar>
          <div className="pixel-content pixel-compose">
            <label
              htmlFor="toggle-anonim"
              className="inline-flex items-center gap-2 rounded-full bg-[#FAD956] px-3 py-1 text-xs font-bold text-[#0B1938] ink-border"
            >
              <input
                id="toggle-anonim"
                type="checkbox"
                checked={anonim}
                disabled={saving}
                onChange={(e) => setAnonim(e.target.checked)}
                className="h-4 w-4 accent-[#0B1938]"
              />
              <span>Mode Anonim</span>
            </label>

            <form onSubmit={handleSubmitAspiration} aria-busy={saving} className="pixel-form mt-4">
              <fieldset disabled={saving} className="min-w-0 space-y-4">
                {!anonim && (
                  <div>
                    <label
                      htmlFor="asp-nama"
                      className="block text-xs font-bold text-[#0B1938]"
                    >
                      Nama Pengirim
                    </label>
                    <input
                      id="asp-nama"
                      type="text"
                      value={namaPengirim}
                      onChange={(e) => setNamaPengirim(e.target.value)}
                      placeholder="Nama Anda"
                      className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3.5 py-2 text-base text-[#0B1938] ink-border"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="asp-kategori"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Kategori
                  </label>
                  <select
                    id="asp-kategori"
                    value={kategori}
                    onChange={(e) => setKategori(e.target.value)}
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3.5 py-2 text-xs font-bold text-[#0B1938] ink-border"
                  >
                    <option value="Akademik & Organisasi">
                      Akademik &amp; Organisasi
                    </option>
                    <option value="Transparansi Keuangan">
                      Transparansi Keuangan
                    </option>
                    <option value="Fasilitas & Kegiatan">
                      Fasilitas &amp; Kegiatan
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="asp-isi"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Pesan Aspirasi
                  </label>
                  <textarea
                    id="asp-isi"
                    aria-invalid={formError === shortMessageError || undefined}
                    aria-describedby={formError ? "asp-form-error" : undefined}
                    rows={3}
                    value={isi}
                    onChange={(e) => setIsi(e.target.value)}
                    placeholder="Tuliskan saran atau masukan Anda..."
                    className="mt-1 w-full rounded-xl bg-[#F5F8FC] p-3 text-base text-[#0B1938] ink-border"
                  />
                </div>

                {formError && (
                  <p
                    id="asp-form-error"
                    role="alert"
                    className="rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]"
                  >
                    {formError}
                  </p>
                )}

                <button type="submit" className="pixel-action w-full">
                  {saving ? "Menyimpan aspirasi…" : "Kirim Aspirasi"}
                </button>
              </fieldset>
            </form>

            {createdTicket && (
              <div
                role="status"
                className="pixel-ticket pixel-arrive mt-4 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm">Aspirasi tersimpan.</p>
                  <p className="break-all font-display text-sm font-bold text-[#0B1938]">
                    Kode Tiket: {createdTicket.nomor_pelacakan}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(createdTicket.nomor_pelacakan);
                      setCopiedCode(true);
                    } catch {
                      setCopiedCode(false);
                    }
                  }}
                  className="pixel-action"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  {copiedCode ? "Tersalin" : "Salin"}
                </button>
              </div>
            )}
          </div>
        </section>

        <section aria-labelledby="heading-lacak-tiket" className="pixel-panel pixel-arrive lg:col-span-5" data-tone="amber">
          <PixelBar icon={Ticket}><h2 id="heading-lacak-tiket" className="pixel-panel-title">Lacak nomor tiket</h2></PixelBar>
          <div className="pixel-content">
            <form onSubmit={handleSearchTicket} className="flex flex-wrap gap-2.5">
              <label htmlFor="input-nomor-tiket" className="sr-only">
                Nomor Tiket
              </label>
              <input
                id="input-nomor-tiket"
                type="text"
                value={trackingInput}
                onChange={(e) => setTrackingInput(e.target.value)}
                placeholder="Masukkan kode tiket"
                maxLength={42}
                disabled={tracking}
                autoComplete="off"
                spellCheck={false}
                required
                className="portal-search pixel-search min-w-0 flex-1 basis-40"
              />
              <button
                type="submit"
                disabled={tracking}
                className="pixel-action"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                Cek
              </button>
            </form>

            <DataStateView
              state={tracking ? "loading" : trackingError ? "error" : "normal"}
              emptyTitle="Belum ada tiket"
              emptyDescription="Masukkan kode yang kamu terima setelah mengirim aspirasi."
              loadingLabel="Memeriksa kode tiket…"
              errorLabel={trackingError}
              onRetry={() => void searchTicket(trackingInput.trim())}
            >
              {trackedResult ? (
                <div key={trackedResult.nomor_pelacakan} role="status" aria-atomic="true" className="pixel-ticket pixel-arrive mt-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-all font-display text-sm font-bold">
                      {trackedResult.nomor_pelacakan}
                    </span>
                    <AspirationStatusBadge status={trackedResult.status} />
                  </div>
                  <div className="mt-3 rounded-xl bg-[#CCF2EA] p-2.5 text-xs font-medium ink-border">
                    <strong>Balasan:</strong>{" "}
                    {trackedResult.tanggapan ||
                      `Diterima (${formatTanggal(trackedResult.tanggal_kirim)}), sedang ditinjau pengurus.`}
                  </div>
                </div>
              ) : (
                <p role="status" aria-atomic="true" className="mt-4 text-sm text-muted">
                  {searchedTicket ? "Tiket tidak ditemukan. Periksa kembali kodenya." : "Masukkan kode yang kamu terima setelah mengirim aspirasi."}
                </p>
              )}
            </DataStateView>
          </div>
        </section>
      </div>
    </div>
  );
}
