import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  PeranPengguna,
  ProdiLamongan,
  WarnaKartuPastel,
} from "@/types/entities";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRupiah(nominal: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(nominal);
}

export function formatTanggal(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function getInitials(name: string): string {
  const clean = name.replace(/\[.*?\]/g, "").trim();
  if (!clean) return "HM";
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function generateTrackingCode(year = 2026): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `ASP-${year}-${suffix}`;
}

export function getPastelSurfaceClass(warna: WarnaKartuPastel): string {
  switch (warna) {
    case "amber":
      return "bg-[#FAD956] text-[#0B1938]";
    case "lavender":
      return "bg-[#D8E4FC] text-[#0B1938]";
    case "sky":
      return "bg-[#C8ECFA] text-[#0B1938]";
    case "mint":
      return "bg-[#CCF2EA] text-[#0B1938]";
  }
}

export function getRoleLabel(role: PeranPengguna): string {
  const map: Record<PeranPengguna, string> = {
    anggota: "Anggota HIMAKALA",
    pengurus_divisi: "Pengurus Divisi",
    ketua_divisi: "Ketua Divisi",
    sekretaris: "Sekretaris (BPH)",
    bendahara: "Bendahara (BPH)",
    ketua_himakala: "Ketua HIMAKALA (Ketua BPH)",
    admin_web: "Admin Web",
  };
  return map[role];
}

export function canCrudProkerWithoutPermission(role: PeranPengguna): boolean {
  return (
    role === "ketua_himakala" ||
    role === "sekretaris" ||
    role === "bendahara" ||
    role === "ketua_divisi"
  );
}

/**
 * Akses pengelolaan akun anggota untuk Ketua HIMAKALA dan Sekretaris.
 */
export function canManageMembersAndPengurus(
  role?: PeranPengguna | null
): boolean {
  return role === "ketua_himakala" || role === "sekretaris";
}

/**
 * Validasi email kampus mahasiswa PENS
 * Contoh valid: mozakiibrahim@it.student.pens.ac.id, nama@mmb.student.pens.ac.id, nama@student.pens.ac.id
 */
export function isValidStudentPensEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  return /^[a-z0-9._%+-]+@([a-z0-9-]+\.)?student\.pens\.ac\.id$/.test(clean);
}

/**
 * Validasi NRP mahasiswa (angka 8 s.d. 14 digit)
 */
export function isValidNrp(nrp: string): boolean {
  const clean = nrp.trim();
  return /^[0-9]{8,14}$/.test(clean);
}

/**
 * Validasi nomor WhatsApp aktif (08... / 628... / +628..., 10 s.d. 15 digit)
 */
export function isValidNoWa(noWa: string): boolean {
  const clean = noWa.replace(/[\s-]/g, "").trim();
  return /^(\+62|62|0)8[0-9]{8,13}$/.test(clean);
}

/**
 * Normalisasi kata unik keamanan: trim, huruf kecil, spasi ganda dirapikan.
 */
export function normalizeKataUnik(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Validasi kata unik keamanan pribadi: 6 s.d. 64 karakter, memuat huruf,
 * hanya huruf/angka/spasi/titik/garis bawah/strip.
 */
export function isValidKataUnik(value: string): boolean {
  const clean = normalizeKataUnik(value);
  return (
    clean.length >= 6 &&
    clean.length <= 64 &&
    /^[a-z0-9 ._-]+$/.test(clean) &&
    /[a-z]/.test(clean)
  );
}

/**
 * Deteksi otomatis Program Studi PSDKU Lamongan dari subdomain email kampus
 */
export function detectProdiFromEmail(email: string): ProdiLamongan {
  const clean = email.trim().toLowerCase();
  if (clean.includes("@mmb.student.pens.ac.id")) {
    return "Multimedia Broadcasting";
  }
  return "Teknik Informatika";
}

/**
 * Membentuk nama rapi dari local-part email kampus jika nama tidak diisi manual
 */
export function formatNameFromCampusEmail(email: string): string {
  const local = email.split("@")[0] || "Anggota HIMAKALA";
  const cleaned = local.replace(/[._-]+/g, " ").trim();
  if (!cleaned) return "Anggota HIMAKALA";
  return cleaned
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Menyusun daftar menjadi baris piramida: baris teratas paling sedikit,
 * makin ke bawah makin lebar. Sisa anggota digabung ke baris terakhir agar
 * tidak ada baris yang hanya berisi satu orang di dasar.
 */
export function buildPyramidRows<T>(items: T[]): T[][] {
  const rows: T[][] = [];
  let index = 0;
  let size = 1;
  while (index < items.length) {
    const remaining = items.length - index;
    if (remaining <= size + Math.floor(size / 2)) {
      rows.push(items.slice(index));
      break;
    }
    rows.push(items.slice(index, index + size));
    index += size;
    size += 1;
  }
  return rows;
}

/**
 * Urutan jabatan kepengurusan untuk formasi piramida:
 * Ketua > Wakil Ketua > Sekretaris/Bendahara > Staff Ahli > Staff Muda.
 */
export function pengurusJabatanRank(jabatan: string): number {
  const value = jabatan.trim().toLowerCase();
  if (value.includes("wakil")) return 1;
  if (value.includes("ketua")) return 0;
  if (value.includes("sekretaris") || value.includes("bendahara")) return 2;
  if (value.includes("staff ahli") || value.includes("staf ahli")) return 3;
  if (value.includes("staff muda") || value.includes("staf muda")) return 4;
  return 5;
}
