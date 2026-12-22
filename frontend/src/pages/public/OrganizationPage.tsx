import { useEffect, useRef, useState } from "react";
import { Code2, Globe2, HandHeart, Megaphone, Network, Users, X } from "lucide-react";
import organizationArt from "@/assets/kartu-organisasi.webp";
import { DataStateView, InitialAvatar } from "@/components/shared/DataStateView";
import { PixelBar, PixelIntro } from "@/components/shared/PixelPanels";
import { buildPyramidRows, pengurusJabatanRank } from "@/lib/utils";
import { useHimakalaStore } from "@/services/himakala-store";
import type { DivisiSlug, Pengurus } from "@/types/entities";

const divisionIcons = {
  bph: Network,
  "luar-negeri": Globe2,
  "dalam-negeri": HandHeart,
  medinfo: Megaphone,
  psdm: Users,
  rstek: Code2,
} satisfies Record<DivisiSlug, typeof Network>;

function sortByJabatan(members: Pengurus[]) {
  return [...members].sort(
    (a, b) =>
      pengurusJabatanRank(a.jabatan) - pengurusJabatanRank(b.jabatan) ||
      a.jabatan.localeCompare(b.jabatan, "id") ||
      a.nama.localeCompare(b.nama, "id"),
  );
}

export function OrganizationPage() {
  const { activePeriod, divisions, members, dataView } = useHimakalaStore();
  const [selectedDivisiId, setSelectedDivisiId] = useState("all");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const periodMembers = members.filter((member) => member.id_periode === activePeriod.id);
  const selectedDivision = divisions.find((division) => division.id === selectedDivisiId);
  const divisionMembers = sortByJabatan(
    periodMembers.filter((member) => member.id_divisi === selectedDivisiId),
  );
  const pyramidRows = buildPyramidRows(divisionMembers);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (selectedDivisiId === "all" || !dialog || dialog.open) return;
    dialog.showModal();
  }, [selectedDivisiId]);

  function closeDialog() {
    dialogRef.current?.close();
  }

  return (
    <div className="pixel-page space-y-7">
      <PixelIntro
        title="Divisi & pengurus HIMAKALA"
        description="Kenali peran tiap divisi. Pilih salah satu divisi untuk melihat struktur pengurusnya."
        image={organizationArt}
      />

      <DataStateView {...dataView("divisi")} emptyTitle="Belum ada divisi" emptyDescription="Daftar divisi akan ditampilkan saat tersedia." isEmpty={divisions.length === 0}>
        <div className="pixel-grid" aria-label="Daftar divisi HIMAKALA" role="group">
          {divisions.map((division) => {
            const Icon = divisionIcons[division.slug] ?? Users;
            const count = periodMembers.filter((member) => member.id_divisi === division.id).length;
            return (
              <button
                key={division.id}
                type="button"
                aria-haspopup="dialog"
                onClick={(event) => {
                  triggerRef.current = event.currentTarget;
                  setSelectedDivisiId(division.id);
                }}
                data-tone={division.warna_kartu}
                className="pixel-panel pixel-card"
              >
                <PixelBar icon={Icon}><span>{count} pengurus</span></PixelBar>
                <div className="pixel-card-body">
                  <span className="pixel-panel-title">{division.nama}</span>
                  <p>{division.deskripsi}</p>
                </div>
              </button>
            );
          })}
        </div>
      </DataStateView>

      <dialog
        ref={dialogRef}
        aria-labelledby="modal-divisi-title"
        onClose={() => {
          setSelectedDivisiId("all");
          triggerRef.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) closeDialog();
        }}
        className="portal-dialog pixel-reading-dialog max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        {selectedDivision && (
          <>
            <PixelBar icon={divisionIcons[selectedDivision.slug] ?? Users}>
              Struktur divisi
            </PixelBar>
            <div className="pixel-content">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 id="modal-divisi-title" className="pixel-heading break-words">
                    {selectedDivision.nama}
                  </h2>
                  <p className="mt-2 text-sm text-muted">{selectedDivision.deskripsi}</p>
                </div>
                <button
                  type="button"
                  onClick={closeDialog}
                  aria-label="Tutup"
                  className="portal-icon-button shrink-0"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <DataStateView
                {...dataView("periode", "pengurus")}
                isEmpty={divisionMembers.length === 0}
                emptyTitle="Belum ada pengurus di divisi ini"
                emptyDescription="Data pengurus akan tampil setelah diisi oleh kepengurusan."
              >
                <div className="mt-6 flex flex-col items-center">
                  {pyramidRows.map((row, rowIndex) => (
                    <div key={rowIndex} className="flex w-full flex-col items-center">
                      {rowIndex > 0 && (
                        <span aria-hidden="true" className="h-4 w-px bg-[#0B1938]/30" />
                      )}
                      <ul className="flex list-none flex-wrap items-end justify-center gap-3 sm:gap-5">
                        {row.map((member) => (
                          <li
                            key={member.id}
                            className="flex w-[6.5rem] flex-col items-center text-center sm:w-[7.5rem]"
                          >
                            <InitialAvatar
                              name={member.nama}
                              bg="bg-white"
                              className="h-16 w-16 text-base sm:h-20 sm:w-20 sm:text-lg"
                            />
                            <p className="mt-2 text-xs font-bold leading-tight text-[#0B1938] [overflow-wrap:anywhere]">
                              {member.nama}
                            </p>
                            <p className="mt-0.5 text-[11px] leading-tight text-muted [overflow-wrap:anywhere]">
                              {member.jabatan}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </DataStateView>

              {divisionMembers.length > 0 && (
                <p className="mt-6 border-t border-[#0B1938]/15 pt-3 text-xs font-semibold text-muted">
                  {divisionMembers.length} pengurus di {selectedDivision.nama} · Periode {activePeriod.nama}
                </p>
              )}
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
