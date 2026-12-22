import { describe, expect, it } from "vitest";
import {
  canCrudProkerWithoutPermission,
  canManageMembersAndPengurus,
  detectProdiFromEmail,
  formatNameFromCampusEmail,
  formatRupiah,
  generateTrackingCode,
  buildPyramidRows,
  getInitials,
  getRoleLabel,
  isValidKataUnik,
  isValidNoWa,
  isValidNrp,
  isValidStudentPensEmail,
  normalizeKataUnik,
  pengurusJabatanRank,
} from "../src/lib/utils";
import {
  applyMenuConfig,
  buildMenuRows,
  isMenuActive,
} from "../src/lib/menu-config";
import {
  INITIAL_ASPIRATIONS,
  INITIAL_BUDGETS,
  INITIAL_DIVISIONS,
  INITIAL_DOCUMENTS,
  INITIAL_MEMBERS,
  INITIAL_NEWS,
  INITIAL_PROKER,
} from "../src/data/initial-data";
import { sanitizeAspirationPayload } from "../../backend/functions/submit-aspiration/index";
import { formatPublicTrackingResponse } from "../../backend/functions/track-aspiration/index";
import { filterVerifiedLegacyMembers } from "../../backend/scripts/migrate-legacy-localstorage";

describe("HIMAKALA Dynamic RBAC & 6 Divisions Verification Suite", () => {
  it("memastikan 6 divisi resmi HIMAKALA terdaftar (BPH, Luar Negeri, Dalam Negeri, Media dan Informasi, PSDM, RSTEK)", () => {
    expect(INITIAL_DIVISIONS).toHaveLength(6);
    const slugs = INITIAL_DIVISIONS.map((d) => d.slug);
    expect(slugs).toEqual([
      "bph",
      "luar-negeri",
      "dalam-negeri",
      "medinfo",
      "psdm",
      "rstek",
    ]);
  });

  it("memulai seluruh tabel operasional tanpa data dummy (kosong & dinamis)", () => {
    expect(INITIAL_PROKER).toHaveLength(0);
    expect(INITIAL_BUDGETS).toHaveLength(0);
    expect(INITIAL_DOCUMENTS).toHaveLength(0);
    expect(INITIAL_NEWS).toHaveLength(0);
    expect(INITIAL_MEMBERS).toHaveLength(0);
    expect(INITIAL_ASPIRATIONS).toHaveLength(0);
  });

  it("memvalidasi aturan hak CRUD proker tanpa izin vs atas izin Ketua Divisi", () => {
    // User biasa (Anggota) & Pengurus Divisi tidak bisa CRUD langsung tanpa izin
    expect(canCrudProkerWithoutPermission("anggota")).toBe(false);
    expect(canCrudProkerWithoutPermission("pengurus_divisi")).toBe(false);

    // Ketua Divisi, Sekretaris, Bendahara, dan Ketua HIMAKALA (Ketua BPH) bebas CRUD tanpa izin siapapun
    expect(canCrudProkerWithoutPermission("ketua_divisi")).toBe(true);
    expect(canCrudProkerWithoutPermission("sekretaris")).toBe(true);
    expect(canCrudProkerWithoutPermission("bendahara")).toBe(true);
    expect(canCrudProkerWithoutPermission("ketua_himakala")).toBe(true);
  });

  it("memetakan label peran Anggota dan Kepengurusan dengan benar", () => {
    expect(getRoleLabel("anggota")).toBe("Anggota HIMAKALA");
    expect(getRoleLabel("pengurus_divisi")).toBe("Pengurus Divisi");
    expect(getRoleLabel("ketua_divisi")).toBe("Ketua Divisi");
    expect(getRoleLabel("sekretaris")).toBe("Sekretaris (BPH)");
    expect(getRoleLabel("bendahara")).toBe("Bendahara (BPH)");
    expect(getRoleLabel("ketua_himakala")).toBe("Ketua HIMAKALA (Ketua BPH)");
  });

  it("menghasilkan nomor pelacakan aspirasi berformat ASP-YYYY-XXXX", () => {
    const code = generateTrackingCode(2026);
    expect(code).toMatch(/^ASP-2026-[A-Z0-9]{4}$/);
  });

  it("memformat nominal anggaran ke mata uang Rupiah", () => {
    const formatted = formatRupiah(1500000);
    expect(formatted).toContain("1.500.000");
  });

  it("menghasilkan inisial 2 huruf untuk avatar pengurus", () => {
    expect(getInitials("Ketua HIMAKALA")).toBe("KH");
    expect(getInitials("Sekretaris BPH")).toBe("SB");
  });

  it("menerapkan konfigurasi menu: aktif, label, dan urutan", () => {
    const items = [
      { to: "/", label: "Beranda" },
      { to: "/proker", label: "Program kerja" },
      { to: "/berita", label: "Berita & galeri" },
    ];
    const config = {
      "publik:proker": { label: "Kegiatan", aktif: false, urutan: 0 },
      "publik:berita": { label: "Kabar", aktif: true, urutan: 1 },
    };
    const hasil = applyMenuConfig(items, config, (item) => {
      if (item.to === "/") return "publik:beranda";
      if (item.to === "/proker") return "publik:proker";
      return "publik:berita";
    });
    expect(hasil.map((item) => item.label)).toEqual(["Beranda", "Kabar"]);
    expect(isMenuActive(config, "publik:proker")).toBe(false);
    expect(isMenuActive(config, "publik:tanpa-override")).toBe(true);
    expect(isMenuActive({ "publik:beranda": { label: "X", aktif: false, urutan: 0 } }, "publik:beranda")).toBe(true);
    expect(buildMenuRows(config).find((row) => row.key === "publik:berita")?.label).toBe("Kabar");
  });

  it("mengurutkan level pengurus: Ketua, Staff Ahli, lalu Staff Muda", () => {
    expect(pengurusJabatanRank("Ketua Divisi RSTEK")).toBe(0);
    expect(pengurusJabatanRank("Wakil Ketua Divisi")).toBe(1);
    expect(pengurusJabatanRank("Sekretaris BPH")).toBe(2);
    expect(pengurusJabatanRank("Staff Ahli RSTEK")).toBe(3);
    expect(pengurusJabatanRank("Staf Ahli Media")).toBe(3);
    expect(pengurusJabatanRank("Staff Muda PSDM")).toBe(4);
    expect(pengurusJabatanRank("Anggota")).toBe(5);
  });

  it("menyusun anggota divisi dalam formasi piramida", () => {
    expect(buildPyramidRows(["a"])).toEqual([["a"]]);
    expect(buildPyramidRows(["a", "b", "c"])).toEqual([["a"], ["b", "c"]]);
    expect(buildPyramidRows(["a", "b", "c", "d", "e", "f"])).toEqual([
      ["a"],
      ["b", "c"],
      ["d", "e", "f"],
    ]);
    expect(buildPyramidRows(["a", "b", "c", "d", "e"]).flat()).toHaveLength(5);
    expect(buildPyramidRows([])).toEqual([]);
  });

  it("menghapus identitas pengirim saat aspirasi dikirim dalam mode anonim", () => {
    const sanitized = sanitizeAspirationPayload({
      kategori: "Internal",
      isi: "Mohon jadwal kegiatan diumumkan lebih awal untuk seluruh anggota.",
      anonim: true,
      nama_pengirim: "Harus Dihapus",
      kontak_opsional: "rahasia@student.pens.ac.id",
    });

    expect(sanitized.anonim).toBe(true);
    expect(sanitized.nama_pengirim).toBeNull();
    expect(sanitized.kontak_opsional).toBeNull();
  });

  it("menyembunyikan kontak pengirim pada respons pelacakan publik", () => {
    const sample = {
      nomor_pelacakan: "ASP-2026-1R7X",
      kategori: "Internal",
      isi: "Usulan kegiatan baru.",
      status: "diterima" as const,
      tanggapan: null,
      tanggal_kirim: "2026-11-15",
      kontak_opsional: "private@student.pens.ac.id",
    };
    const response = formatPublicTrackingResponse(sample);
    expect(response.nomor_pelacakan).toBe("ASP-2026-1R7X");
    expect("kontak_opsional" in response).toBe(false);
  });

  it("menyaring placeholder 'Entitas' saat migrasi localStorage lama", () => {
    const filtered = filterVerifiedLegacyMembers([
      {
        id: "bph",
        name: "BPH",
        description: "Badan Pengurus Harian",
        members: [
          {
            id: "1",
            name: "Krisna Machmud Irfandi",
            role: "Ketua",
            department: "Teknik Informatika",
            instagram: "https://instagram.com",
          },
          {
            id: "2",
            name: "Entitas",
            role: "Bendahara",
            department: "Multimedia Broadcasting",
          },
        ],
      },
    ]);

    expect(filtered).toHaveLength(1);
    expect(filtered[0].name).toBe("Krisna Machmud Irfandi");
    expect(filtered[0].instagram).toBeNull();
  });

  it("memvalidasi registrasi anggota biasa menggunakan Email Kampus PENS, NRP, dan No. WA", () => {
    expect(isValidStudentPensEmail("mozakiibrahim@it.student.pens.ac.id")).toBe(
      true
    );
    expect(isValidStudentPensEmail("mahasiswa@mmb.student.pens.ac.id")).toBe(
      true
    );
    expect(isValidStudentPensEmail("mahasiswa@student.pens.ac.id")).toBe(true);
    expect(isValidStudentPensEmail("mozakiibrahim@gmail.com")).toBe(false);

    expect(isValidNrp("3124500021")).toBe(true);
    expect(isValidNrp("12345")).toBe(false);

    expect(isValidNoWa("0812-3456-7890")).toBe(true);
    expect(isValidNoWa("123")).toBe(false);

    expect(detectProdiFromEmail("mozakiibrahim@it.student.pens.ac.id")).toBe(
      "Teknik Informatika"
    );
    expect(detectProdiFromEmail("budi@mmb.student.pens.ac.id")).toBe(
      "Multimedia Broadcasting"
    );
    expect(
      formatNameFromCampusEmail("mozakiibrahim@it.student.pens.ac.id")
    ).toBe("Mozakiibrahim");
  });

  it("memvalidasi kata unik keamanan untuk registrasi dan lupa password", () => {
    expect(isValidKataUnik("kucingoren2019")).toBe(true);
    expect(isValidKataUnik("  Kucing Oren  ")).toBe(true);
    expect(isValidKataUnik("abc")).toBe(false);
    expect(isValidKataUnik("12345678")).toBe(false);
    expect(isValidKataUnik("kata@unik!")).toBe(false);
    expect(normalizeKataUnik("  Kucing   Oren  ")).toBe("kucing oren");
  });

  it("membatasi hak menambah anggota dan mengangkat pengurus HIMAKALA hanya untuk Ketua HIMAKALA dan Sekretaris", () => {
    expect(canManageMembersAndPengurus("ketua_himakala")).toBe(true);
    expect(canManageMembersAndPengurus("sekretaris")).toBe(true);
    expect(canManageMembersAndPengurus("bendahara")).toBe(false);
    expect(canManageMembersAndPengurus("ketua_divisi")).toBe(false);
    expect(canManageMembersAndPengurus("pengurus_divisi")).toBe(false);
    expect(canManageMembersAndPengurus("anggota")).toBe(false);
  });
});
