import type {
  Anggaran,
  Aspirasi,
  Berita,
  Divisi,
  Dokumen,
  Galeri,
  LogAktivitas,
  Pendaftaran,
  Pengurus,
  Periode,
  Proker,
} from "@/types/entities";

// Periode Aktif
export const INITIAL_PERIODS: Periode[] = [
  {
    id: "periode-2026-2027",
    nama: "2026/2027",
    tahun_mulai: 2026,
    tahun_selesai: 2027,
    status_aktif: true,
    ringkasan_capaian: "Periode aktif kepengurusan HIMAKALA.",
  },
];

// 6 Divisi Resmi Kepengurusan HIMAKALA:
// 1. BPH (termasuk Ketua HIMAKALA / Ketua BPH, Sekretaris, Bendahara)
// 2. Luar Negeri
// 3. Dalam Negeri
// 4. Media dan Informasi
// 5. PSDM
// 6. RSTEK
export const INITIAL_DIVISIONS: Divisi[] = [
  {
    id: "div-bph",
    slug: "bph",
    nama: "BPH",
    deskripsi: "Badan Pengurus Harian (Ketua HIMAKALA / Ketua BPH, Sekretaris, Bendahara).",
    warna_kartu: "amber",
  },
  {
    id: "div-ln",
    slug: "luar-negeri",
    nama: "Luar Negeri",
    deskripsi: "Hubungan eksternal, kolaborasi antar-himpunan, dan kemitraan luar kampus.",
    warna_kartu: "sky",
  },
  {
    id: "div-dn",
    slug: "dalam-negeri",
    nama: "Dalam Negeri",
    deskripsi: "Koordinasi internal mahasiswa, aspirasi anggota, dan kegiatan dalam kampus.",
    warna_kartu: "mint",
  },
  {
    id: "div-medinfo",
    slug: "medinfo",
    nama: "Media dan Informasi",
    deskripsi: "Publikasi informasi resmi, media kreatif, dan dokumentasi kegiatan.",
    warna_kartu: "lavender",
  },
  {
    id: "div-psdm",
    slug: "psdm",
    nama: "PSDM",
    deskripsi: "Pengembangan Sumber Daya Mahasiswa, kaderisasi, dan keanggotaan.",
    warna_kartu: "amber",
  },
  {
    id: "div-rstek",
    slug: "rstek",
    nama: "RSTEK",
    deskripsi: "Riset dan Teknologi serta pengembangan karya inovasi mahasiswa.",
    warna_kartu: "sky",
  },
];

// Seluruh data operasional dimulai KOSONG (Tanpa Data Dummy)
// Seluruh isian ditambahkan secara dinamis oleh kepengurusan yang login.
export const INITIAL_MEMBERS: Pengurus[] = [];
export const INITIAL_PROKER: Proker[] = [];
export const INITIAL_BUDGETS: Anggaran[] = [];
export const INITIAL_DOCUMENTS: Dokumen[] = [];
export const INITIAL_NEWS: Berita[] = [];
export const INITIAL_GALLERY: Galeri[] = [];
export const INITIAL_ASPIRATIONS: Aspirasi[] = [];
export const INITIAL_REGISTRATIONS: Pendaftaran[] = [];
export const INITIAL_ACTIVITY_LOGS: LogAktivitas[] = [];
