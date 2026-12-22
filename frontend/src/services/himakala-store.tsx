import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  INITIAL_ACTIVITY_LOGS,
  INITIAL_ASPIRATIONS,
  INITIAL_BUDGETS,
  INITIAL_DIVISIONS,
  INITIAL_DOCUMENTS,
  INITIAL_GALLERY,
  INITIAL_MEMBERS,
  INITIAL_NEWS,
  INITIAL_PERIODS,
  INITIAL_PROKER,
} from "@/data/initial-data";
import { isMenuActive, type MenuConfig } from "@/lib/menu-config";
import {
  canCrudProkerWithoutPermission,
  canManageMembersAndPengurus,
  detectProdiFromEmail,
  formatNameFromCampusEmail,
  isValidKataUnik,
  isValidNoWa,
  isValidNrp,
  isValidStudentPensEmail,
  normalizeKataUnik,
} from "@/lib/utils";
import type { SaveResult } from "@/services/confirmed-save";
import {
  fetchProfile,
  mapProfile,
  profileColumns,
  registerMemberRequest,
  signInMember,
} from "@/services/member-auth";
import type {
  HealthService,
  ServerHealthWindow,
  ServerStatusInfo,
} from "@/services/server-status";
import { isSupabaseConfigured, sessionStorageKey, supabase } from "@/services/supabase-client";
import type {
  Anggaran,
  Aspirasi,
  Berita,
  Divisi,
  Dokumen,
  Galeri,
  KategoriDokumen,
  LogAktivitas,
  Pendaftaran,
  Pengguna,
  Pengurus,
  ProfileInput,
  PeranPengurus,
  Periode,
  ProdiLamongan,
  Proker,
  StatusAspirasi,
  StatusProker,
  VisibilitasDokumen,
  WebSettings,
} from "@/types/entities";

export type UIStateSimulation = "normal" | "loading" | "empty" | "error";

const portalTables = [
  "divisi", "periode", "proker", "published_proker", "anggaran", "dokumen", "berita",
  "pengurus", "aspirasi", "pengguna", "division_staff_candidates", "galeri",
  "himakala_web_settings", "chair_candidates", "web_admin_log", "himakala_menu_config",
] as const;

type PortalTable = typeof portalTables[number];
type ReadState = Exclude<UIStateSimulation, "empty">;

type TrackedAspiration = Pick<Aspirasi, "nomor_pelacakan" | "status" | "tanggal_kirim" | "tanggapan">;
type CreatedAspiration = TrackedAspiration & { id: string };
type AppointmentCandidate = Pick<Pengguna, "id" | "nama" | "nrp" | "prodi"> & { email?: string };
type ChairCandidate = Pick<Pengguna, "id" | "nama" | "nrp" | "peran">;

const unavailableError = "Layanan HIMAKALA belum tersedia. Coba lagi nanti.";

const profilePhotoBucket = "foto-profil";
const activityPhotoBucket = "foto-kegiatan";
const profilePhotoMaxBytes = 2 * 1024 * 1024;
const profilePhotoExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function activityPhotoPath(url?: string) {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${activityPhotoBucket}/`;
  const index = url.indexOf(marker);
  if (index === -1) return null;
  const path = url.slice(index + marker.length).split("?")[0];
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function profilePhotoPath(url?: string) {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${profilePhotoBucket}/`;
  const index = url.indexOf(marker);
  if (index === -1) return null;
  const path = url.slice(index + marker.length).split("?")[0];
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

interface HimakalaStoreContextValue {
  periods: Periode[];
  selectedPeriodId: string;
  setSelectedPeriodId: (id: string) => void;
  activePeriod: Periode;
  divisions: Divisi[];
  members: Pengurus[];
  prokers: Proker[];
  publishedProkers: Proker[];
  budgets: Anggaran[];
  documents: Dokumen[];
  newsList: Berita[];
  gallery: Galeri[];
  aspirations: Aspirasi[];
  registrationCounts: Record<string, number>;
  users: Pengguna[];
  divisionStaffCandidates: AppointmentCandidate[];
  chairCandidates: ChairCandidate[];
  webAdminLog: LogAktivitas[];
  webSettings: WebSettings;
  saveWebSettings: (settings: WebSettings) => Promise<boolean>;
  appointChair: (id: string) => Promise<boolean>;
  menuConfig: MenuConfig;
  isMenuActive: (key: string) => boolean;
  saveMenuConfig: (items: {
    key: string;
    label: string;
    aktif: boolean;
    urutan: number;
  }[]) => Promise<boolean>;
  readServerStatus: () => Promise<ServerStatusInfo | null>;
  readServerHealth: (hours: number) => Promise<ServerHealthWindow | null>;
  recordBrowserHealth: (
    layanan: Exclude<HealthService, "database">,
    ok: boolean,
    latensiMs: number,
    keterangan: string,
  ) => Promise<void>;
  activityLogs: LogAktivitas[];

  uiState: UIStateSimulation;
  setUiState: (state: UIStateSimulation) => void;
  dataView: (...tables: PortalTable[]) => { state: UIStateSimulation; onRetry: () => void };

  // Status Supabase
  isCloudConnected: boolean;

  // Sesi Autentikasi User Biasa vs Kepengurusan 6 Divisi (Berdasarkan Enum Database)
  currentUser: Pengguna | null;
  isSessionLoading: boolean;
  saveOwnProfile: (input: ProfileInput) => Promise<SaveResult<ProfileInput>>;
  uploadProfilePhoto: (file: File) => Promise<SaveResult<{ foto_url: string }>>;
  removeProfilePhoto: () => Promise<SaveResult<{ foto_url: null }>>;
  isKepengurusan: boolean;
  canManageMembership: boolean;
  currentDivision: Divisi | null;
  loginWithCredentials: (
    identifier: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; user?: Pengguna }>;
  registerMemberAccount: (payload: {
    nama?: string;
    nrp: string;
    no_wa: string;
    email: string;
    password: string;
    confirmPassword: string;
    kata_unik: string;
    prodi?: ProdiLamongan;
    autoLogin?: boolean;
  }, submissionId: string) => Promise<SaveResult<Pengguna>>;
  appointMemberAsPengurus: (payload: {
    userId: string;
    peran: PeranPengurus;
    id_divisi: string;
    jabatan: string;
    prodi?: ProdiLamongan;
  }) => Promise<{ ok: boolean; error?: string }>;
  toggleMemberActiveStatus: (
    userId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  deleteUserAccount: (userId: string) => Promise<{ ok: boolean; error?: string }>;

  // Aksi Publik / Anggota
  submitAspiration: (payload: {
    kategori: string;
    isi: string;
    anonim: boolean;
    nama_pengirim?: string;
    kontak_opsional?: string;
  }, submissionId: string) => Promise<SaveResult<CreatedAspiration>>;
  trackAspiration: (code: string) => Promise<SaveResult<TrackedAspiration | null>>;
  registerForProker: (payload: {
    id_proker: string;
    nama: string;
    nrp: string;
    prodi: ProdiLamongan;
    peran_dipilih: "Peserta" | "Panitia";
    kontak: string;
    alasan: string;
  }, submissionId: string) => Promise<SaveResult<Pendaftaran>>;

  // CRUD Proker (Otomatis cek tanpa izin vs butuh izin Ketua Divisi)
  createProker: (payload: {
    judul: string;
    deskripsi: string;
    tujuan: string;
    target_peserta: string;
    id_divisi: string;
    pic: string;
    tanggal_mulai: string;
    tanggal_selesai: string;
    status: StatusProker;
    progres: number;
  }) => Promise<boolean>;
  updateProker: (
    id: string,
    payload: {
      judul: string;
      deskripsi: string;
      pic: string;
      status: StatusProker;
      progres: number;
    }
  ) => Promise<boolean>;
  deleteProker: (id: string) => Promise<boolean>;
  approveProkerPermission: (prokerId: string) => Promise<boolean>;
  rejectProkerPermission: (prokerId: string) => Promise<boolean>;

  // CRUD Modul Divisi Lainnya
  upsertBudgetByTreasurer: (payload: {
    id_proker: string;
    rencana: number;
    realisasi: number;
    keterangan: string;
  }) => Promise<boolean>;
  deleteBudget: (budgetId: string) => Promise<boolean>;
  uploadDocument: (payload: {
    judul: string;
    kategori: KategoriDokumen;
    nomor_dokumen: string;
    ringkasan: string;
    visibilitas: VisibilitasDokumen;
  }) => Promise<boolean>;
  deleteDocument: (docId: string) => Promise<boolean>;
  toggleDocumentVisibility: (docId: string) => Promise<boolean>;
  respondToAspiration: (
    aspirationId: string,
    status: StatusAspirasi,
    tanggapan: string
  ) => Promise<boolean>;
  deleteAspiration: (aspirationId: string) => Promise<boolean>;
  createNewsArticle: (payload: {
    judul: string;
    ringkasan: string;
    isi: string;
    kategori: Berita["kategori"];
  }, fotoFile?: File) => Promise<boolean>;
  uploadGalleryPhoto: (galleryId: string, file: File) => Promise<SaveResult<{ foto_url: string }>>;
  removeGalleryPhoto: (galleryId: string) => Promise<SaveResult<{ foto_url: null }>>;
  deleteNewsArticle: (newsId: string) => Promise<boolean>;
  deleteMember: (memberId: string) => Promise<boolean>;
}

const HimakalaStoreContext = createContext<HimakalaStoreContextValue | null>(null);

export function HimakalaStoreProvider({ children }: { children: React.ReactNode }) {
  const loadPortalTables = useRef<((tables: PortalTable[]) => void) | null>(null);
  const [periods, setPeriods] = useState<Periode[]>(INITIAL_PERIODS);
  const [selectedPeriodId, setSelectedPeriodId] = useState("periode-2026-2027");
  const [divisions, setDivisions] = useState<Divisi[]>(INITIAL_DIVISIONS);
  const [members, setMembers] = useState<Pengurus[]>(INITIAL_MEMBERS);
  const [prokers, setProkers] = useState<Proker[]>(INITIAL_PROKER);
  const [publishedProkers, setPublishedProkers] = useState<Proker[]>(INITIAL_PROKER);
  const [budgets, setBudgets] = useState<Anggaran[]>(INITIAL_BUDGETS);
  const [documents, setDocuments] = useState<Dokumen[]>(INITIAL_DOCUMENTS);
  const [newsList, setNewsList] = useState<Berita[]>(INITIAL_NEWS);
  const [gallery, setGallery] = useState<Galeri[]>(INITIAL_GALLERY);
  const [aspirations, setAspirations] = useState<Aspirasi[]>(INITIAL_ASPIRATIONS);
  const [registrationCounts, setRegistrationCounts] = useState<Record<string, number>>({});
  const [users, setUsers] = useState<Pengguna[]>([]);
  const [divisionStaffCandidates, setDivisionStaffCandidates] = useState<AppointmentCandidate[]>([]);
  const [chairCandidates, setChairCandidates] = useState<ChairCandidate[]>([]);
  const [webAdminLog, setWebAdminLog] = useState<LogAktivitas[]>([]);
  const [menuConfig, setMenuConfig] = useState<MenuConfig>({});
  const [webSettings, setWebSettings] = useState<WebSettings>({ nama_portal: "HIMAKALA", pengumuman: "" });
  const activityLogs = INITIAL_ACTIVITY_LOGS;

  const [uiState, setUiState] = useState<UIStateSimulation>("normal");
  const [readStates, setReadStates] = useState(() =>
    new Map<PortalTable, ReadState>(portalTables.map((table) => [table, supabase ? "loading" : "normal"]))
  );

  function dataView(...tables: PortalTable[]) {
    const failed = tables.filter((table) => readStates.get(table) === "error");
    const state: UIStateSimulation = uiState !== "normal" ? uiState : failed.length > 0 ? "error" :
      tables.some((table) => readStates.get(table) === "loading") ? "loading" : "normal";
    return {
      state,
      onRetry: () => {
        setUiState("normal");
        loadPortalTables.current?.(failed);
      },
    };
  }
  const [currentUser, setCurrentUser] = useState<Pengguna | null>(null);
  const [isSessionLoading, setIsSessionLoading] = useState(Boolean(supabase));
  const sessionUserId = currentUser?.id;
  const sessionRole = currentUser?.peran;
  const sessionDivision = currentUser?.divisi_slug;

  useEffect(() => {
    // The previous browser cache included passwords and protected data.
    try { window.localStorage.removeItem("himakala_portal_state_v2_dynamic"); } catch { /* Storage may be blocked. */ }
    if (!supabase) return;
    const client = supabase;
    let pending: ReturnType<typeof setTimeout> | undefined;
    let revision = 0;
    const { data: { subscription } } = client.auth.onAuthStateChange((_, session) => {
      clearTimeout(pending);
      const version = ++revision;
      if (!session) {
        setCurrentUser(null);
        setIsSessionLoading(false);
        return;
      }
      // Supabase processes Auth callbacks under its session lock.
      pending = setTimeout(() => {
        void fetchProfile(session.user.id).then((profile) => {
          if (version === revision) setCurrentUser(profile?.status === "aktif" ? profile : null);
        }).catch(() => {
          if (version === revision) setCurrentUser(null);
        }).finally(() => {
          if (version === revision) setIsSessionLoading(false);
        });
      }, 0);
    });
    return () => {
      revision++;
      clearTimeout(pending);
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    const activeRequests = new Map<PortalTable, AbortController>();
    let disposed = false;
    const canReadUsers = canManageMembersAndPengurus(sessionRole);
    const canReadAspirations = sessionRole === "ketua_himakala" || (
      (sessionRole === "ketua_divisi" || sessionRole === "pengurus_divisi") && sessionDivision === "dalam-negeri"
    );
    const allowedTables = portalTables.filter((table) =>
      table === "pengguna" ? canReadUsers
        : table === "division_staff_candidates" ? sessionRole === "ketua_divisi"
        : table === "chair_candidates" || table === "web_admin_log" ? sessionRole === "admin_web"
        : table === "aspirasi" ? canReadAspirations : true
    );
    setUsers([]);
    setDivisionStaffCandidates([]);
    setChairCandidates([]);
    setWebAdminLog([]);
    setAspirations([]);
    setDocuments([]);
    setBudgets([]);
    setProkers([]);
    setNewsList([]);

    function updateStatus(table: PortalTable, status: ReadState) {
      setReadStates((previous) => new Map(previous).set(table, status));
    }

    async function read(table: PortalTable) {
      activeRequests.get(table)?.abort();
      const controller = new AbortController();
      activeRequests.set(table, controller);
      updateStatus(table, "loading");
      const timeout = setTimeout(() => controller.abort(), 12000);

      try {
        const request = table === "published_proker"
          ? client.rpc("himakala_published_programs")
          : table === "division_staff_candidates"
          ? client.rpc("himakala_division_staff_candidates")
          : table === "chair_candidates" ? client.rpc("himakala_chair_candidates")
          : table === "web_admin_log" ? client.from("log_aktivitas").select("*").order("waktu", { ascending: false }).limit(30)
          : client.from(table).select(table === "pengguna" ? profileColumns : "*");
        let { data, error } = await request.abortSignal(controller.signal);
        // Keep the existing catalog usable against projects that have not applied the new migration yet.
        if (table === "published_proker" && (error?.code === "PGRST202" || error?.code === "42883")) {
          ({ data, error } = await client.from("proker").select("*")
            .eq("status_izin", "disetujui").abortSignal(controller.signal));
        }
        if (disposed || activeRequests.get(table) !== controller) return;
        if (error || !Array.isArray(data)) {
          updateStatus(table, "error");
          return;
        }

        switch (table) {
          case "divisi": setDivisions(data.length ? data as Divisi[] : INITIAL_DIVISIONS); break;
          case "periode": {
            const loaded = data as Periode[];
            if (loaded.length > 0) {
              setPeriods(loaded);
              setSelectedPeriodId((current) =>
                (loaded.some((period) => period.id === current) ? current : undefined) ??
                loaded.find((period) => period.status_aktif)?.id ?? loaded[0].id
              );
            }
            break;
          }
          case "proker": setProkers(data as Proker[]); break;
          case "published_proker": setPublishedProkers(data as Proker[]); break;
          case "anggaran": setBudgets(data as Anggaran[]); break;
          case "dokumen": setDocuments(data as Dokumen[]); break;
          case "berita": setNewsList(data as Berita[]); break;
          case "pengurus": setMembers(data as Pengurus[]); break;
          case "galeri": setGallery(data as Galeri[]); break;
          case "aspirasi": setAspirations(data as Aspirasi[]); break;
          case "pengguna": setUsers((data as unknown as Parameters<typeof mapProfile>[0][]).map(mapProfile)); break;
          case "division_staff_candidates": setDivisionStaffCandidates(data as AppointmentCandidate[]); break;
          case "chair_candidates": setChairCandidates(data as ChairCandidate[]); break;
          case "web_admin_log": setWebAdminLog(data as LogAktivitas[]); break;
          case "himakala_web_settings": if (data[0]) setWebSettings(data[0] as WebSettings); break;
          case "himakala_menu_config": {
            const rows = data as { item_key: string; label: string; aktif: boolean; urutan: number }[];
            const next: MenuConfig = {};
            for (const row of rows) {
              next[row.item_key] = { label: row.label, aktif: row.aktif, urutan: row.urutan };
            }
            setMenuConfig(next);
            break;
          }
        }
        updateStatus(table, "normal");
      } catch {
        if (!disposed && activeRequests.get(table) === controller) updateStatus(table, "error");
      } finally {
        clearTimeout(timeout);
        if (activeRequests.get(table) === controller) activeRequests.delete(table);
      }
    }

    function load(tables: PortalTable[]) {
      const requested = new Set(tables);
      if (requested.has("proker")) requested.add("published_proker");
      for (const table of requested) if (allowedTables.includes(table)) void read(table);
    }

    loadPortalTables.current = load;
    load(allowedTables);
    void client.rpc("himakala_event_counts").then(({ data, error }) => {
      if (!disposed && !error && Array.isArray(data)) {
        setRegistrationCounts(Object.fromEntries(data.map(({ id_proker, total }) => [id_proker, Number(total)])));
      }
    });
    return () => {
      disposed = true;
      loadPortalTables.current = null;
      for (const controller of activeRequests.values()) controller.abort();
    };
  }, [sessionUserId, sessionRole, sessionDivision]);

  const activePeriod =
    periods.find((p) => p.id === selectedPeriodId) || periods[0];

  const isKepengurusan =
    currentUser !== null && currentUser.peran !== "anggota" && currentUser.peran !== "admin_web";

  const canManageMembership = canManageMembersAndPengurus(currentUser?.peran);

  const currentDivision =
    divisions.find((d) => d.slug === currentUser?.divisi_slug || d.id === currentUser?.divisi_slug) || null;

  function todayStr(): string {
    return new Date().toISOString().slice(0, 10);
  }

  async function saveOwnProfile(input: ProfileInput): Promise<SaveResult<ProfileInput>> {
    if (!supabase || !currentUser) return { ok: false, error: "Silakan masuk kembali." };

    const profileId = currentUser.id;
    const nama = input.nama.trim();
    const no_wa = input.no_wa.replace(/[\s-]/g, "");
    if (nama.length < 2 || nama.length > 120) {
      return { ok: false, error: "Nama harus terdiri dari 2 sampai 120 karakter." };
    }
    if (no_wa && !isValidNoWa(no_wa)) {
      return { ok: false, error: "Masukkan nomor WhatsApp yang valid, misalnya 081234567890." };
    }

    const { data, error } = await supabase.from("pengguna")
      .update({ nama, no_wa: no_wa || null, prodi: input.prodi || null })
      .eq("id", profileId)
      .select("nama,no_wa,prodi")
      .maybeSingle();
    if (error || !data) return { ok: false, error: "Profil gagal disimpan. Coba lagi." };

    setCurrentUser((user) => user?.id === profileId ? {
      ...user, nama: data.nama, no_wa: data.no_wa ?? undefined, prodi: data.prodi ?? undefined,
    } : user);
    loadPortalTables.current?.(["pengguna"]);
    return { ok: true, data: { nama: data.nama, no_wa: data.no_wa ?? "", prodi: data.prodi ?? "" } };
  }

  async function uploadProfilePhoto(file: File): Promise<SaveResult<{ foto_url: string }>> {
    if (!supabase || !currentUser) return { ok: false, error: "Silakan masuk kembali." };

    const extension = profilePhotoExtensions[file.type];
    if (!extension) {
      return { ok: false, error: "Format foto harus JPG, PNG, atau WebP." };
    }
    if (file.size === 0) {
      return { ok: false, error: "Berkas foto kosong. Pilih foto lain." };
    }
    if (file.size > profilePhotoMaxBytes) {
      return { ok: false, error: "Ukuran foto maksimal 2 MB." };
    }

    const profileId = currentUser.id;
    const previousUrl = currentUser.foto_url;
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !authUser) return { ok: false, error: "Sesi tidak valid. Silakan masuk kembali." };

    const path = `${authUser.id}/avatar-${Date.now()}.${extension}`;
    const storage = supabase.storage.from(profilePhotoBucket);
    const { error: uploadError } = await storage.upload(path, file, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });
    if (uploadError) {
      return { ok: false, error: "Foto gagal diunggah. Pastikan format JPG/PNG/WebP dan ukuran maksimal 2 MB." };
    }

    const foto_url = storage.getPublicUrl(path).data.publicUrl;
    const { data, error } = await supabase.from("pengguna")
      .update({ foto_url })
      .eq("id", profileId)
      .select("foto_url")
      .maybeSingle();
    if (error || !data?.foto_url) {
      await storage.remove([path]);
      return { ok: false, error: "Foto gagal disimpan ke profil. Coba lagi." };
    }

    const previousPath = profilePhotoPath(previousUrl);
    if (previousPath && previousPath !== path && previousPath.startsWith(`${authUser.id}/`)) {
      await storage.remove([previousPath]);
    }

    const savedUrl = data.foto_url as string;
    setCurrentUser((user) => user?.id === profileId ? { ...user, foto_url: savedUrl } : user);
    loadPortalTables.current?.(["pengguna"]);
    return { ok: true, data: { foto_url: savedUrl } };
  }

  async function removeProfilePhoto(): Promise<SaveResult<{ foto_url: null }>> {
    if (!supabase || !currentUser) return { ok: false, error: "Silakan masuk kembali." };

    const profileId = currentUser.id;
    const previousUrl = currentUser.foto_url;
    const { data, error } = await supabase.from("pengguna")
      .update({ foto_url: null })
      .eq("id", profileId)
      .select("id")
      .maybeSingle();
    if (error || !data?.id) return { ok: false, error: "Foto profil gagal dihapus. Coba lagi." };

    const previousPath = profilePhotoPath(previousUrl);
    if (previousPath) {
      await supabase.storage.from(profilePhotoBucket).remove([previousPath]);
    }

    setCurrentUser((user) => user?.id === profileId ? { ...user, foto_url: undefined } : user);
    loadPortalTables.current?.(["pengguna"]);
    return { ok: true, data: { foto_url: null } };
  }

  async function loginWithCredentials(identifier: string, password: string) {
    const cleanInput = identifier.trim().toLowerCase();
    if (!cleanInput || !password) return { ok: false, error: "Email / NRP dan password wajib diisi." };
    if (!supabase) return { ok: false, error: unavailableError };
    try {
      const identity = await signInMember(cleanInput, password);
      if (!identity) return { ok: false, error: "Email / NRP atau password tidak cocok, atau email belum terverifikasi." };
      const profile = await fetchProfile(identity.id);
      if (!profile || profile.status !== "aktif") {
        await supabase.auth.signOut({ scope: "local" });
        return { ok: false, error: "Profil anggota belum aktif. Hubungi Ketua atau Sekretaris HIMAKALA." };
      }
      return { ok: true, user: profile };
    } catch {
      await supabase.auth.signOut({ scope: "local" });
      return { ok: false, error: "Login belum dapat dikonfirmasi. Coba lagi." };
    }
  }

  async function registerMemberAccount(payload: {
    nama?: string;
    nrp: string;
    no_wa: string;
    email: string;
    password: string;
    confirmPassword: string;
    kata_unik: string;
    prodi?: ProdiLamongan;
    autoLogin?: boolean;
  }, _submissionId: string): Promise<SaveResult<Pengguna>> {
    const cleanNrp = payload.nrp.trim();
    const cleanWa = payload.no_wa.replace(/[\s-]/g, "").trim();
    const cleanEmail = payload.email.trim().toLowerCase();
    const pass1 = payload.password.trim();
    const pass2 = payload.confirmPassword.trim();
    const kataUnik = normalizeKataUnik(payload.kata_unik);

    // Jika dipanggil dari panel admin (autoLogin === false), pastikan hanya Ketua atau Sekretaris yang boleh menambah anggota
    if (payload.autoLogin === false && !canManageMembersAndPengurus(currentUser?.peran)) {
      return {
        ok: false,
        error: "Hanya Ketua HIMAKALA dan Sekretaris yang dapat menambahkan anggota.",
      };
    }

    if (!isValidNrp(cleanNrp)) {
      return {
        ok: false,
        error: "NRP wajib berupa angka 8 hingga 14 digit (contoh: 3125500001).",
      };
    }

    if (!isValidNoWa(cleanWa)) {
      return {
        ok: false,
        error: "Nomor WhatsApp tidak valid (contoh: 081234567890).",
      };
    }

    if (!isValidStudentPensEmail(cleanEmail)) {
      return {
        ok: false,
        error:
          "Wajib menggunakan email kampus mahasiswa PENS (contoh: mozakiibrahim@it.student.pens.ac.id).",
      };
    }

    if (pass1.length < 6) {
      return {
        ok: false,
        error: "Password minimal terdiri dari 6 karakter.",
      };
    }

    if (pass1 !== pass2) {
      return {
        ok: false,
        error: "Konfirmasi password (input password ke-2) tidak sama.",
      };
    }

    if (!kataUnik) {
      return { ok: false, error: "Kata unik keamanan wajib diisi." };
    }
    if (!isValidKataUnik(kataUnik)) {
      return {
        ok: false,
        error:
          "Kata unik keamanan minimal 6 karakter, memuat huruf, dan hanya boleh berisi huruf, angka, spasi, titik, garis bawah, atau strip.",
      };
    }
    if (kataUnik === pass1.toLowerCase()) {
      return { ok: false, error: "Kata unik keamanan tidak boleh sama dengan password." };
    }

    if (!supabase) return { ok: false, error: unavailableError };
    const profile = {
      nama: payload.nama?.trim() || formatNameFromCampusEmail(cleanEmail),
      nrp: cleanNrp,
      no_wa: cleanWa,
      prodi: payload.prodi || detectProdiFromEmail(cleanEmail),
    };
    const saveError = "Registrasi belum dapat dikonfirmasi. Periksa email dan NRP, lalu coba lagi.";
    if (payload.autoLogin === false) {
      const result = await registerMemberRequest({
        action: "create-member",
        email: cleanEmail,
        password: pass1,
        ...profile,
        kata_unik: kataUnik,
      }, saveError);
      if (!result.ok || !result.authUserId) return { ok: false, error: result.error || saveError };
      const savedProfile = await fetchProfile(result.authUserId);
      if (!savedProfile) return { ok: false, error: saveError };
      loadPortalTables.current?.(["pengguna"]);
      return { ok: true, data: savedProfile };
    }
    const result = await registerMemberRequest({
      action: "register-member",
      email: cleanEmail,
      password: pass1,
      ...profile,
      kata_unik: kataUnik,
    }, saveError);
    if (!result.ok) return { ok: false, error: result.error || saveError };
    return {
      ok: true,
      data: {
        ...profile,
        id: result.authUserId || "",
        email: cleanEmail,
        peran: "anggota",
        status: "aktif",
      },
    };
  }

  async function changeMembership(
    targetId: string,
    action: "aktif" | "nonaktif" | "angkat" | "berhentikan" | "hapus",
    fields: Record<string, string> = {},
  ) {
    const appointsOwnStaff = action === "angkat" && currentUser?.peran === "ketua_divisi";
    if (!supabase || (!canManageMembersAndPengurus(currentUser?.peran) && !appointsOwnStaff)) {
      return { ok: false, error: "Akses pengelolaan anggota tidak tersedia." };
    }
    const { error } = await supabase.rpc("himakala_manage_member", {
      target_id: targetId, action, ...fields,
    });
    if (error) return { ok: false, error: "Perubahan anggota gagal atau tidak diizinkan." };
    loadPortalTables.current?.(["pengguna", "pengurus", "division_staff_candidates"]);
    return { ok: true };
  }

  async function appointMemberAsPengurus(payload: {
    userId: string;
    peran: PeranPengurus;
    id_divisi: string;
    jabatan: string;
    prodi?: ProdiLamongan;
  }) {
    const candidate = currentUser?.peran === "ketua_divisi"
      ? divisionStaffCandidates.find((user) => user.id === payload.userId)
      : users.find((user) => user.id === payload.userId && user.status === "aktif");
    if (!candidate) {
      return { ok: false, error: "Hanya anggota aktif yang dapat diangkat." };
    }
    const forBph = ["ketua_himakala", "sekretaris", "bendahara"].includes(payload.peran);
    const divisionId = forBph ? divisions.find((division) => division.slug === "bph")?.id : payload.id_divisi;
    if (!divisionId) return { ok: false, error: "Divisi belum tersedia." };
    return changeMembership(candidate.id, "angkat", {
      target_role: payload.peran, division_id: divisionId, period_id: selectedPeriodId,
      job_title: payload.jabatan.trim() || "Pengurus Divisi",
      study_program: payload.prodi || candidate.prodi || detectProdiFromEmail(candidate.email ?? ""),
    });
  }

  async function saveWebSettings(settings: WebSettings) {
    if (!supabase || currentUser?.peran !== "admin_web") return false;
    const nama_portal = settings.nama_portal.trim();
    const pengumuman = settings.pengumuman.trim();
    const { error } = await supabase.rpc("himakala_update_web_settings", { portal_name: nama_portal, announcement: pengumuman });
    if (error) return false;
    setWebSettings({ nama_portal, pengumuman });
    loadPortalTables.current?.(["himakala_web_settings", "web_admin_log"]);
    return true;
  }

  async function saveMenuConfig(items: {
    key: string;
    label: string;
    aktif: boolean;
    urutan: number;
  }[]) {
    if (!supabase || currentUser?.peran !== "admin_web") return false;
    const { error } = await supabase.rpc("himakala_update_menu_config", { items });
    if (error) return false;
    loadPortalTables.current?.(["himakala_menu_config"]);
    return true;
  }

  async function readServerStatus(): Promise<ServerStatusInfo | null> {
    if (!supabase || currentUser?.peran !== "admin_web") return null;
    const { data, error } = await supabase.rpc("himakala_server_status");
    if (error || !data) return null;
    return data as ServerStatusInfo;
  }

  async function readServerHealth(hours: number): Promise<ServerHealthWindow | null> {
    if (!supabase || currentUser?.peran !== "admin_web") return null;
    const { data, error } = await supabase.rpc("himakala_server_health_window", { p_hours: hours });
    if (error || !data) return null;
    return data as ServerHealthWindow;
  }

  async function recordBrowserHealth(
    layanan: Exclude<HealthService, "database">,
    ok: boolean,
    latensiMs: number,
    keterangan: string,
  ) {
    if (!supabase || currentUser?.peran !== "admin_web") return;
    await supabase.rpc("himakala_record_browser_health", {
      p_layanan: layanan,
      p_ok: ok,
      p_latensi_ms: latensiMs,
      p_keterangan: keterangan,
    });
  }

  async function appointChair(id: string) {
    if (!supabase || currentUser?.peran !== "admin_web") return false;
    const { error } = await supabase.rpc("himakala_appoint_chair", { target_id: id });
    if (error) return false;
    loadPortalTables.current?.(["chair_candidates", "pengurus", "web_admin_log"]);
    return true;
  }

  async function toggleMemberActiveStatus(userId: string) {
    const target = users.find((user) => user.id === userId);
    if (!target) return { ok: false, error: "Data anggota tidak ditemukan." };
    return changeMembership(userId, target.status === "aktif" ? "nonaktif" : "aktif");
  }

  async function deleteUserAccount(userId: string) {
    return changeMembership(userId, "hapus");
  }

  async function logout() {
    setCurrentUser(null);
    if (!supabase) return;
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      window.sessionStorage.removeItem(sessionStorageKey);
      window.location.assign("/");
    }
  }

  async function submitAspiration(payload: {
    kategori: string;
    isi: string;
    anonim: boolean;
    nama_pengirim?: string;
    kontak_opsional?: string;
  }, submissionId: string): Promise<SaveResult<CreatedAspiration>> {
    if (!supabase) return { ok: false, error: unavailableError };
    const { data, error } = await supabase.rpc("himakala_submit_aspiration", {
      submission_id: submissionId, category: payload.kategori, message: payload.isi,
      anonymous: payload.anonim, sender_name: payload.nama_pengirim ?? null,
      contact: payload.kontak_opsional ?? null,
    });
    if (error || data?.id !== submissionId) {
      return { ok: false, error: "Penyimpanan aspirasi belum dapat dikonfirmasi. Coba lagi." };
    }
    return { ok: true, data };
  }

  async function trackAspiration(code: string): Promise<SaveResult<TrackedAspiration | null>> {
    if (!supabase) return { ok: false, error: unavailableError };
    const { data, error } = await supabase.rpc("himakala_track_aspiration", { tracking_code: code });
    if (error) return { ok: false, error: "Gagal memeriksa tiket. Coba lagi." };
    return { ok: true, data };
  }

  async function registerForProker(payload: Omit<Pendaftaran, "id" | "tanggal_daftar">, submissionId: string): Promise<SaveResult<Pendaftaran>> {
    if (!supabase) return { ok: false, error: unavailableError };
    const { data, error } = await supabase.rpc("himakala_register_event", {
      submission_id: submissionId, program_id: payload.id_proker, full_name: payload.nama,
      student_number: payload.nrp, study_program: payload.prodi, participation: payload.peran_dipilih,
      phone: payload.kontak, reason: payload.alasan,
    });
    if (error || data !== submissionId) return { ok: false, error: "Pendaftaran belum dapat dikonfirmasi. Coba lagi." };

    const counts = await supabase.rpc("himakala_event_counts");
    if (!counts.error && Array.isArray(counts.data)) {
      setRegistrationCounts(Object.fromEntries(counts.data.map(({ id_proker, total }) => [id_proker, Number(total)])));
    }
    return { ok: true, data: { ...payload, id: submissionId, tanggal_daftar: todayStr() } };
  }

  async function createProker(payload: {
    judul: string; deskripsi: string; tujuan: string; target_peserta: string;
    id_divisi: string; pic: string; tanggal_mulai: string; tanggal_selesai: string;
    status: StatusProker; progres: number;
  }) {
    if (!supabase || !isKepengurusan || !currentUser) return false;
    const id = crypto.randomUUID();
    const slug = payload.judul.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const { data, error } = await supabase.from("proker").insert({
      ...payload, id, slug: (slug || "proker") + "-" + id.slice(0, 8),
      tahap_selesai: Math.round(payload.progres / 20), total_tahap: 5,
      id_periode: selectedPeriodId,
      status_izin: canCrudProkerWithoutPermission(currentUser.peran) ? "disetujui" : "menunggu_izin_kabid",
      aksi_pengajuan: "buat", pengusul_nama: currentUser.nama, pengusul_peran: currentUser.peran,
    }).select("id").single();
    if (error || data?.id !== id) return false;
    loadPortalTables.current?.(["proker"]);
    return true;
  }

  async function updateProker(id: string, payload: Pick<Proker, "judul" | "deskripsi" | "pic" | "status" | "progres">) {
    if (!supabase || !currentUser) return false;
    if (currentUser.peran === "pengurus_divisi") {
      const { data, error } = await supabase.rpc("himakala_submit_program_change", {
        program_id: id, operation: "ubah", title: payload.judul, description: payload.deskripsi,
        person_in_charge: payload.pic, progress_status: payload.status, progress_percent: payload.progres,
      });
      if (error || data?.id !== id) return false;
    } else {
      const program = prokers.find((entry) => entry.id === id);
      if (!program) return false;
      const { data, error } = await supabase.from("proker").update({
        ...payload, tahap_selesai: Math.round(payload.progres * program.total_tahap / 100),
        terakhir_diperbarui: todayStr(),
      }).eq("id", id).select("id").maybeSingle();
      if (error || data?.id !== id) return false;
    }
    loadPortalTables.current?.(["proker"]);
    return true;
  }

  async function deleteProker(id: string) {
    if (!supabase || !currentUser) return false;
    if (currentUser.peran === "pengurus_divisi") {
      const { data, error } = await supabase.rpc("himakala_submit_program_change", { program_id: id, operation: "hapus" });
      if (error || data?.id !== id) return false;
      loadPortalTables.current?.(["proker"]);
      return true;
    }
    return deleteRow("proker", id, ["proker", "anggaran"]);
  }

  async function decideProgram(id: string, approve: boolean) {
    if (!supabase) return false;
    const { error } = await supabase.rpc("himakala_decide_program", { program_id: id, approve });
    if (error) return false;
    loadPortalTables.current?.(["proker", "anggaran"]);
    return true;
  }

  async function deleteRow(table: PortalTable, id: string, refresh = [table]) {
    if (!supabase) return false;
    const { data, error } = await supabase.from(table).delete().eq("id", id).select("id").maybeSingle();
    if (error || data?.id !== id) return false;
    loadPortalTables.current?.(refresh);
    return true;
  }

  async function upsertBudgetByTreasurer(payload: Pick<Anggaran, "id_proker" | "rencana" | "realisasi" | "keterangan">) {
    if (!supabase) return false;
    const existing = budgets.find((budget) => budget.id_proker === payload.id_proker);
    const fields = { ...payload, status_persetujuan: "disetujui", terakhir_diperbarui: todayStr() };
    const request = existing
      ? supabase.from("anggaran").update(fields).eq("id", existing.id)
      : supabase.from("anggaran").insert(fields);
    const { data, error } = await request.select("id").maybeSingle();
    if (error || !data?.id) return false;
    loadPortalTables.current?.(["anggaran"]);
    return true;
  }

  async function uploadDocument(payload: Pick<Dokumen, "judul" | "kategori" | "nomor_dokumen" | "ringkasan" | "visibilitas">) {
    if (!supabase) return false;
    const { data, error } = await supabase.from("dokumen").insert({ ...payload, id_periode: selectedPeriodId })
      .select("id").single();
    if (error || !data?.id) return false;
    loadPortalTables.current?.(["dokumen"]);
    return true;
  }

  async function toggleDocumentVisibility(id: string) {
    if (!supabase) return false;
    const document = documents.find((item) => item.id === id);
    if (!document) return false;
    const { data, error } = await supabase.from("dokumen")
      .update({ visibilitas: document.visibilitas === "publik" ? "internal" : "publik" })
      .eq("id", id).select("id").maybeSingle();
    if (error || data?.id !== id) return false;
    loadPortalTables.current?.(["dokumen"]);
    return true;
  }

  async function respondToAspiration(id: string, status: StatusAspirasi, tanggapan: string) {
    if (!supabase) return false;
    const { data, error } = await supabase.from("aspirasi").update({
      status, tanggapan: tanggapan.trim(), tanggal_respon: todayStr(),
    }).eq("id", id).select("id").maybeSingle();
    if (error || data?.id !== id) return false;
    loadPortalTables.current?.(["aspirasi"]);
    return true;
  }

  async function uploadActivityPhoto(file: File): Promise<SaveResult<{ foto_url: string }>> {
    if (!supabase || !currentUser) return { ok: false, error: "Silakan masuk kembali." };

    const extension = profilePhotoExtensions[file.type];
    if (!extension) return { ok: false, error: "Format foto harus JPG, PNG, atau WebP." };
    if (file.size === 0) return { ok: false, error: "Berkas foto kosong. Pilih foto lain." };
    if (file.size > profilePhotoMaxBytes) return { ok: false, error: "Ukuran foto maksimal 2 MB." };

    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    if (authError || !authUser) return { ok: false, error: "Sesi tidak valid. Silakan masuk kembali." };

    const path = `${authUser.id}/kegiatan-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${extension}`;
    const storage = supabase.storage.from(activityPhotoBucket);
    const { error: uploadError } = await storage.upload(path, file, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });
    if (uploadError) {
      return { ok: false, error: "Foto gagal diunggah. Pastikan format JPG/PNG/WebP dan ukuran maksimal 2 MB." };
    }
    return { ok: true, data: { foto_url: storage.getPublicUrl(path).data.publicUrl } };
  }

  async function createNewsArticle(
    payload: Pick<Berita, "judul" | "ringkasan" | "isi" | "kategori">,
    fotoFile?: File,
  ) {
    if (!supabase || !currentUser) return false;

    let foto_url: string | undefined;
    if (fotoFile) {
      const uploaded = await uploadActivityPhoto(fotoFile);
      if (!uploaded.ok) return false;
      foto_url = uploaded.data.foto_url;
    }

    const slug = payload.judul.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const { data, error } = await supabase.from("berita").insert({
      ...payload, ...(foto_url ? { foto_url } : {}),
      slug: (slug || "berita") + "-" + crypto.randomUUID().slice(0, 8),
      penulis: currentUser.nama, status_terbit: true,
    }).select("id").single();
    if (error || !data?.id) {
      const uploadedPath = activityPhotoPath(foto_url);
      if (uploadedPath) await supabase.storage.from(activityPhotoBucket).remove([uploadedPath]);
      return false;
    }
    loadPortalTables.current?.(["berita"]);
    return true;
  }

  async function uploadGalleryPhoto(
    galleryId: string,
    file: File,
  ): Promise<SaveResult<{ foto_url: string }>> {
    if (!supabase || !currentUser) return { ok: false, error: "Silakan masuk kembali." };
    const item = gallery.find((entry) => entry.id === galleryId);
    const uploaded = await uploadActivityPhoto(file);
    if (!uploaded.ok) return uploaded;

    const foto_url = uploaded.data.foto_url;
    const { data, error } = await supabase.from("galeri")
      .update({ foto_url })
      .eq("id", galleryId)
      .select("foto_url")
      .maybeSingle();
    if (error || !data?.foto_url) {
      const uploadedPath = activityPhotoPath(foto_url);
      if (uploadedPath) await supabase.storage.from(activityPhotoBucket).remove([uploadedPath]);
      return { ok: false, error: "Foto gagal disimpan ke kegiatan. Coba lagi." };
    }

    const previousPath = activityPhotoPath(item?.foto_url);
    if (previousPath && previousPath !== activityPhotoPath(foto_url)) {
      await supabase.storage.from(activityPhotoBucket).remove([previousPath]);
    }
    loadPortalTables.current?.(["galeri"]);
    return { ok: true, data: { foto_url: data.foto_url as string } };
  }

  async function removeGalleryPhoto(
    galleryId: string,
  ): Promise<SaveResult<{ foto_url: null }>> {
    if (!supabase || !currentUser) return { ok: false, error: "Silakan masuk kembali." };
    const item = gallery.find((entry) => entry.id === galleryId);
    const { data, error } = await supabase.from("galeri")
      .update({ foto_url: null })
      .eq("id", galleryId)
      .select("id")
      .maybeSingle();
    if (error || !data?.id) return { ok: false, error: "Foto kegiatan gagal dihapus. Coba lagi." };

    const previousPath = activityPhotoPath(item?.foto_url);
    if (previousPath) await supabase.storage.from(activityPhotoBucket).remove([previousPath]);
    loadPortalTables.current?.(["galeri"]);
    return { ok: true, data: { foto_url: null } };
  }

  async function deleteMember(memberId: string) {
    if (!supabase || !canManageMembersAndPengurus(currentUser?.peran)) return false;
    const { error } = await supabase.rpc("himakala_remove_officer", { officer_id: memberId });
    if (error) return false;
    loadPortalTables.current?.(["pengguna", "pengurus"]);
    return true;
  }

  return (
    <HimakalaStoreContext.Provider
      value={{
        periods,
        selectedPeriodId,
        setSelectedPeriodId,
        activePeriod,
        divisions,
        members,
        prokers,
        publishedProkers,
        budgets,
        documents,
        newsList,
        gallery,
        aspirations,
        registrationCounts,
        users,
        divisionStaffCandidates,
        chairCandidates,
        webAdminLog,
        webSettings,
        saveWebSettings,
        appointChair,
        menuConfig,
        isMenuActive: (key) => isMenuActive(menuConfig, key),
        saveMenuConfig,
        readServerStatus,
        readServerHealth,
        recordBrowserHealth,
        activityLogs,
        uiState,
        setUiState,
        dataView,
        isCloudConnected: isSupabaseConfigured,
        currentUser,
        isSessionLoading,
        saveOwnProfile,
        uploadProfilePhoto,
        removeProfilePhoto,
        isKepengurusan,
        canManageMembership,
        currentDivision,
        loginWithCredentials,
        registerMemberAccount,
        appointMemberAsPengurus,
        toggleMemberActiveStatus,
        logout,
        deleteUserAccount,
        submitAspiration,
        trackAspiration,
        registerForProker,
        createProker,
        updateProker,
        deleteProker,
        approveProkerPermission: (id) => decideProgram(id, true),
        rejectProkerPermission: (id) => decideProgram(id, false),
        upsertBudgetByTreasurer,
        deleteBudget: (id) => deleteRow("anggaran", id),
        uploadDocument,
        deleteDocument: (id) => deleteRow("dokumen", id),
        toggleDocumentVisibility,
        respondToAspiration,
        deleteAspiration: (id) => deleteRow("aspirasi", id),
        createNewsArticle,
        uploadGalleryPhoto,
        removeGalleryPhoto,
        deleteNewsArticle: (id) => deleteRow("berita", id),
        deleteMember,
      }}
    >
      {children}
    </HimakalaStoreContext.Provider>
  );
}

export function useHimakalaStore() {
  const ctx = useContext(HimakalaStoreContext);
  if (!ctx) {
    throw new Error("useHimakalaStore wajib digunakan di dalam HimakalaStoreProvider");
  }
  return ctx;
}
