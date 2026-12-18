import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Code2, Globe2, HandHeart, Megaphone, Network, Users } from "lucide-react";
import organizationArt from "@/assets/kartu-organisasi.webp";
import { DataStateView, InitialAvatar } from "@/components/shared/DataStateView";
import { PixelBar, PixelIntro } from "@/components/shared/PixelPanels";
import { useHimakalaStore } from "@/services/himakala-store";
import type { DivisiSlug } from "@/types/entities";

const divisionIcons = {
  bph: Network,
  "luar-negeri": Globe2,
  "dalam-negeri": HandHeart,
  medinfo: Megaphone,
  psdm: Users,
  rstek: Code2,
} satisfies Record<DivisiSlug, typeof Network>;

export function OrganizationPage() {
  const {
    activePeriod, divisions, members, dataView, isKepengurusan,
  } = useHimakalaStore();
  const [selectedDivisiId, setSelectedDivisiId] = useState("all");
  const navigate = useNavigate();

  const periodMembers = members.filter((member) => member.id_periode === activePeriod.id);
  const filteredMembers = periodMembers.filter(
    (member) => selectedDivisiId === "all" || member.id_divisi === selectedDivisiId
  );
  const selectedDivision = divisions.find((division) => division.id === selectedDivisiId);

  return (
    <div className="pixel-page space-y-7">
      <PixelIntro
        title="Divisi & pengurus HIMAKALA"
        description="Kenali peran tiap divisi dan pilih salah satunya untuk menyaring daftar pengurus."
        image={organizationArt}
      />

      <DataStateView {...dataView("divisi")} emptyTitle="Belum ada divisi" emptyDescription="Daftar divisi akan ditampilkan saat tersedia." isEmpty={divisions.length === 0}>
        <div className="pixel-grid" aria-label="Filter daftar pengurus" role="group">
          {divisions.map((division) => {
            const Icon = divisionIcons[division.slug] ?? Users;
            const count = periodMembers.filter((member) => member.id_divisi === division.id).length;
            const selected = selectedDivisiId === division.id;
            return (
              <button
                key={division.id}
                type="button"
                aria-pressed={selected}
                aria-controls="daftar-pengurus"
                onClick={() => setSelectedDivisiId(selected ? "all" : division.id)}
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

      <section id="daftar-pengurus" aria-labelledby="judul-pengurus" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="judul-pengurus" className="pixel-heading" aria-live="polite">
            {selectedDivision?.nama ?? "Daftar pengurus"}
          </h2>
          {selectedDivision && (
            <button type="button" className="pixel-action" onClick={() => setSelectedDivisiId("all")}>
              Semua divisi
            </button>
          )}
        </div>
        <DataStateView
          {...dataView("periode", "pengurus")}
          isEmpty={filteredMembers.length === 0}
          emptyTitle="Daftar pengurus masih kosong"
          emptyDescription={
            isKepengurusan
              ? "Tambahkan pengurus tiap divisi melalui menu Data Pengurus."
              : "Data pengurus akan tampil setelah diisi oleh kepengurusan."
          }
          emptyActionLabel={isKepengurusan ? "Tambah Pengurus" : undefined}
          onEmptyAction={isKepengurusan ? () => navigate("/admin?tab=pengurus") : undefined}
        >
          <div className="pixel-grid">
            {filteredMembers.map((member) => {
              const division = divisions.find((item) => item.id === member.id_divisi);
              return (
                <article key={member.id} className="pixel-panel pixel-card" data-tone={division?.warna_kartu}>
                  <PixelBar icon={Users}>
                    <span>{division?.nama ?? "Pengurus"}</span>
                    <span>{member.prodi === "Teknik Informatika" ? "TI" : "MMB"}</span>
                  </PixelBar>
                  <div className="pixel-card-body">
                    <div className="flex min-w-0 items-start gap-3">
                      <InitialAvatar name={member.nama} bg="bg-white" />
                      <div className="min-w-0">
                        <h3 className="pixel-panel-title">{member.nama}</h3>
                        <p className="mt-1">{member.jabatan}</p>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </DataStateView>
      </section>
    </div>
  );
}
