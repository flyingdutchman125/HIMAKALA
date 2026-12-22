export interface MenuOverride {
  label: string;
  aktif: boolean;
  urutan: number;
}

export type MenuConfig = Record<string, MenuOverride>;

export interface MenuCatalogItem {
  key: string;
  label: string;
  hint?: string;
}

export interface MenuRow {
  key: string;
  scope: "publik" | "admin";
  defaultLabel: string;
  label: string;
  aktif: boolean;
  urutan: number;
  alwaysActive: boolean;
}

/** Menu yang tidak boleh dimatikan agar portal dan pengelola menu tetap bisa dibuka. */
export const ALWAYS_ACTIVE_MENU_KEYS = new Set(["publik:beranda", "admin:kelola-menu"]);

export const PUBLIC_MENU_CATALOG: MenuCatalogItem[] = [
  { key: "publik:beranda", label: "Beranda", hint: "Halaman utama" },
  { key: "publik:organisasi", label: "Organisasi", hint: "/organisasi, /tentang, /kontak" },
  { key: "publik:proker", label: "Program kerja", hint: "/proker" },
  { key: "publik:berita", label: "Berita & galeri", hint: "/berita, /galeri" },
  { key: "publik:aspirasi", label: "Aspirasi", hint: "/aspirasi" },
  { key: "publik:transparansi", label: "Transparansi", hint: "/transparansi (khusus anggota)" },
];

export const ADMIN_MENU_CATALOG: MenuCatalogItem[] = [
  { key: "admin:proker", label: "Proker 6 Divisi" },
  { key: "admin:izin", label: "Izin Proker" },
  { key: "admin:keuangan", label: "Kas & Anggaran" },
  { key: "admin:dokumen", label: "Dokumen & SK" },
  { key: "admin:pengguna", label: "Anggota Aktif" },
  { key: "admin:pengurus", label: "Angkat Pengurus" },
  { key: "admin:berita", label: "Berita Medinfo" },
  { key: "admin:aspirasi", label: "Aspirasi Anggota" },
  { key: "admin:pengaturan-web", label: "Pengaturan Web" },
  { key: "admin:status-server", label: "Status Server" },
  { key: "admin:kelola-menu", label: "Kelola Menu" },
  { key: "admin:angkat-ketua", label: "Angkat Ketua HIMAKALA" },
  { key: "admin:log-web", label: "Log Aktivitas" },
];

export function isMenuActive(config: MenuConfig, key: string) {
  if (ALWAYS_ACTIVE_MENU_KEYS.has(key)) return true;
  return config[key]?.aktif ?? true;
}

export function adminMenuKey(to: string): string | undefined {
  const queryIndex = to.indexOf("?");
  if (queryIndex === -1) return undefined;
  const tab = new URLSearchParams(to.slice(queryIndex + 1)).get("tab");
  return tab ? `admin:${tab}` : undefined;
}

/**
 * Terapkan konfigurasi menu (aktif, label, urutan) pada daftar menu.
 * Item tanpa override tetap memakai urutan aslinya.
 */
export function applyMenuConfig<T extends { label: string }>(
  items: T[],
  config: MenuConfig,
  keyOf: (item: T) => string | undefined,
): T[] {
  return items
    .map((item, index) => {
      const key = keyOf(item);
      const override = key ? config[key] : undefined;
      const label = override?.label?.trim();
      return {
        item: label ? { ...item, label } : item,
        active: key ? isMenuActive(config, key) : true,
        order: override?.urutan ?? index,
        index,
      };
    })
    .filter((entry) => entry.active)
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map((entry) => entry.item);
}

/** Baris editor menu untuk scope publik maupun admin. */
export function buildMenuRows(config: MenuConfig): MenuRow[] {
  const rows: MenuRow[] = [];
  const groups = [
    ["publik", PUBLIC_MENU_CATALOG],
    ["admin", ADMIN_MENU_CATALOG],
  ] as const;
  for (const [scope, catalog] of groups) {
    catalog.forEach((entry, index) => {
      const override = config[entry.key];
      rows.push({
        key: entry.key,
        scope,
        defaultLabel: entry.label,
        label: override?.label?.trim() || entry.label,
        aktif: isMenuActive(config, entry.key),
        urutan: override?.urutan ?? index,
        alwaysActive: ALWAYS_ACTIVE_MENU_KEYS.has(entry.key),
      });
    });
  }
  return rows;
}
