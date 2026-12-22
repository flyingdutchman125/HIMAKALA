import React, { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, Edit3, LockKeyhole, Plus, ShieldCheck, Trash2, X } from "lucide-react";
import { useConfirmedSubmission } from "@/hooks/use-confirmed-submission";
import { PixelBar } from "@/components/shared/PixelPanels";
import { WebAdminPanel } from "@/pages/admin/WebAdminPanel";
import { canCrudProkerWithoutPermission, formatRupiah, getRoleLabel } from "@/lib/utils";
import { requestPasswordReset } from "@/services/member-auth";
import { useHimakalaStore } from "@/services/himakala-store";
import type {
  Berita,
  Divisi,
  KategoriDokumen,
  PeranPengurus,
  ProdiLamongan,
  Proker,
  StatusAspirasi,
  StatusProker,
  VisibilitasDokumen,
} from "@/types/entities";

type AdminTab =
  | "proker"
  | "izin"
  | "keuangan"
  | "dokumen"
  | "pengurus"
  | "berita"
  | "aspirasi"
  | "pengguna";

type ProkerFilters = { query: string; status: StatusProker | "all" };
const defaultProkerFilters: ProkerFilters = { query: "", status: "all" };

function filterProkerList(rows: Proker[], divisions: Divisi[], filters: ProkerFilters) {
  const words = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const divisionNames = new Map(divisions.map((division) => [division.id, division.nama]));

  return rows.filter((row) => {
    if (filters.status !== "all" && row.status !== filters.status) return false;
    const text = [row.judul, row.pic, row.pengusul_nama, divisionNames.get(row.id_divisi)]
      .join(" ")
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

function ProkerListFilters({
  listName, placeholder, filters, onChange, total, found,
}: {
  listName: string;
  placeholder: string;
  filters: ProkerFilters;
  onChange: (filters: ProkerFilters) => void;
  total: number;
  found: number;
}) {
  const hasFilters = Boolean(filters.query.trim()) || filters.status !== "all";

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 basis-48 text-xs font-semibold text-ink">
          Cari {listName}
          <input
            type="search"
            value={filters.query}
            onChange={(event) => onChange({ ...filters, query: event.target.value })}
            placeholder={placeholder}
            className="mt-1 block min-h-[42px] w-full rounded-xl bg-[#F5F8FC] px-3 py-2 text-sm ink-border"
          />
        </label>
        <label className="text-xs font-semibold text-ink">
          Status program kerja
          <select
            value={filters.status}
            onChange={(event) => onChange({ ...filters, status: event.target.value as ProkerFilters["status"] })}
            className="mt-1 block min-h-[42px] w-full rounded-xl bg-[#F5F8FC] px-3 py-2 text-sm ink-border"
          >
            <option value="all">Semua status</option>
            <option value="direncanakan">Direncanakan</option>
            <option value="berjalan">Berjalan</option>
            <option value="selesai">Selesai</option>
            <option value="batal">Dibatalkan</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" aria-atomic="true" className="text-xs font-semibold text-muted">
          {found} dari {total} {listName}
        </p>
        {hasFilters && (
          <button
            type="button"
            onClick={() => onChange(defaultProkerFilters)}
            className="min-h-[34px] rounded-xl bg-white px-2.5 py-1 text-xs font-bold text-ink ink-border hover:bg-[#FAD956]"
          >
            Hapus filter
          </button>
        )}
      </div>
    </div>
  );
}

export function AdminPanelPage() {
  const {
    divisions,
    prokers,
    budgets,
    documents,
    aspirations,
    members,
    newsList,
    gallery,
    users,
    divisionStaffCandidates,
    activePeriod,
    dataView,
    currentUser,
    isKepengurusan,
    canManageMembership,
    currentDivision,
    loginWithCredentials,
    registerMemberAccount,
    appointMemberAsPengurus,
    toggleMemberActiveStatus,
    deleteUserAccount,
    createProker,
    updateProker,
    deleteProker,
    approveProkerPermission,
    rejectProkerPermission,
    upsertBudgetByTreasurer,
    deleteBudget,
    uploadDocument,
    deleteDocument,
    toggleDocumentVisibility,
    respondToAspiration,
    deleteAspiration,
    createNewsArticle,
    uploadGalleryPhoto,
    removeGalleryPhoto,
    isMenuActive,
    deleteNewsArticle,
    deleteMember,
  } = useHimakalaStore();

  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab") as AdminTab | null;

  // State Login Biasa (Email & Password)
  const [loginMode, setLoginMode] = useState<"login" | "forgot">("login");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotKataUnik, setForgotKataUnik] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [forgotNotice, setForgotNotice] = useState("");
  const [isSendingReset, setIsSendingReset] = useState(false);

  // State Tambah Anggota Aktif HIMAKALA (Khusus Ketua & Sekretaris)
  const [usrNama, setUsrNama] = useState("");
  const [usrNrp, setUsrNrp] = useState("");
  const [usrWa, setUsrWa] = useState("");
  const [usrEmail, setUsrEmail] = useState("");
  const [usrPassword, setUsrPassword] = useState("");
  const [usrConfirmPassword, setUsrConfirmPassword] = useState("");
  const [usrKataUnik, setUsrKataUnik] = useState("");
  const [usrError, setUsrError] = useState("");
  const { saving: isRegisteringMember, save: saveMember } = useConfirmedSubmission();

  // State Pengangkatan Pengurus dari Anggota Aktif (Khusus Ketua & Sekretaris)
  const [selectedCandidateId, setSelectedCandidateId] = useState("");
  const [usrPeran, setUsrPeran] =
    useState<PeranPengurus | null>(null);
  const [memJabatan, setMemJabatan] = useState("");
  const [memProdi, setMemProdi] = useState<ProdiLamongan>("Teknik Informatika");
  const [memDivisi, setMemDivisi] = useState("div-bph");
  const [memError, setMemError] = useState("");

  // State CRUD Proker
  const prokerTitleRef = useRef<HTMLInputElement>(null);
  const [editingProkerId, setEditingProkerId] = useState<string | null>(null);
  const [prokerJudul, setProkerJudul] = useState("");
  const [prokerDivisi, setProkerDivisi] = useState("div-bph");
  const [prokerPic, setProkerPic] = useState("");
  const [prokerDeskripsi, setProkerDeskripsi] = useState("");
  const [prokerStatus, setProkerStatus] = useState<StatusProker>("direncanakan");
  const [prokerProgres, setProkerProgres] = useState(0);
  const [prokerFilters, setProkerFilters] = useState(defaultProkerFilters);
  const [approvalFilters, setApprovalFilters] = useState(defaultProkerFilters);

  // State Keuangan
  const [budgetProkerId, setBudgetProkerId] = useState("");
  const [budgetRencana, setBudgetRencana] = useState(0);
  const [budgetRealisasi, setBudgetRealisasi] = useState(0);
  const [budgetKeterangan, setBudgetKeterangan] = useState("");

  // State Dokumen
  const [docJudul, setDocJudul] = useState("");
  const [docKategori, setDocKategori] = useState<KategoriDokumen>("SK");
  const [docNomor, setDocNomor] = useState("");
  const [docVisibilitas, setDocVisibilitas] =
    useState<VisibilitasDokumen>("publik");

  // State Berita Medinfo
  const [newsJudul, setNewsJudul] = useState("");
  const [newsKategori, setNewsKategori] =
    useState<Berita["kategori"]>("Kegiatan");
  const [newsIsi, setNewsIsi] = useState("");
  const [newsFoto, setNewsFoto] = useState<File | null>(null);
  const newsFotoInput = useRef<HTMLInputElement>(null);

  // State Respon Aspirasi
  const [aspResponseMap, setAspResponseMap] = useState<Record<string, string>>(
    {}
  );
  const [feedbackBanner, setFeedbackBanner] = useState("");

  async function handleForgotSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (isSendingReset) return;
    setForgotError("");
    setForgotNotice("");
    setIsSendingReset(true);
    try {
      const result = await requestPasswordReset(forgotIdentifier, forgotKataUnik);
      if (!result.ok) {
        setForgotError(result.error || "Permintaan reset password gagal.");
        return;
      }
      setForgotNotice(
        "Data akun dan kata unik keamanan cocok. Tautan reset password sudah dikirim ke email akun. Periksa inbox atau folder spam.",
      );
    } finally {
      setIsSendingReset(false);
    }
  }

  // Jika User Biasa (Anggota HIMAKALA) atau Tamu mengakses /admin -> Tampilkan Form Login Kepengurusan
  if (currentUser?.peran === "admin_web") return <WebAdminPanel />;

  if (!isKepengurusan || !currentUser) {
    return (
      <div className="pixel-page pixel-admin">
        <section className="pixel-panel pixel-arrive mx-auto max-w-lg" data-tone="amber">
          <PixelBar icon={LockKeyhole}>Panel pengurus HIMAKALA</PixelBar>
          <div className="pixel-content">
            <h1 className="pixel-heading">
              {loginMode === "forgot"
                ? "Lupa password panel pengurus"
                : "Masuk ke panel pengurus"}
            </h1>
            <p className="mt-2 text-sm text-muted">
              {loginMode === "forgot"
                ? "Masukkan email kampus, email pengurus, atau NRP yang terdaftar beserta kata unik keamanan yang dibuat saat registrasi. Kami akan mengirim tautan untuk membuat password baru ke email akunmu."
                : (
                  <>
                    Halaman ini khusus Pengurus HIMAKALA. Syarat menjadi Pengurus adalah
                    berstatus <strong>Anggota Aktif HIMAKALA</strong> dan diangkat oleh{" "}
                    <strong>Ketua HIMAKALA</strong> atau <strong>Sekretaris</strong>.
                  </>
                )}
            </p>

            {currentUser && currentUser.peran === "anggota" && loginMode === "login" && (
              <div className="mt-3 rounded-xl bg-[#C8ECFA] p-2.5 text-[11px] font-medium text-[#0B1938]">
                Anda sedang login sebagai Anggota Biasa ({currentUser.nama} - NRP{" "}
                {currentUser.nrp || "-"}). Hubungi Ketua atau Sekretaris BPH jika
                Anda bertugas sebagai pengurus periode ini.
              </div>
            )}

            {loginMode === "forgot" ? (
              <form
                onSubmit={handleForgotSubmit}
                aria-busy={isSendingReset}
                aria-describedby={forgotError ? "page-forgot-error" : undefined}
                className="mt-4 space-y-3"
              >
                <div>
                  <label
                    htmlFor="page-forgot-identifier"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Email Kampus / Email Pengurus / NRP
                  </label>
                  <input
                    id="page-forgot-identifier"
                    autoComplete="username"
                    type="text"
                    required
                    value={forgotIdentifier}
                    onChange={(event) => {
                      setForgotIdentifier(event.target.value);
                      setForgotError("");
                      setForgotNotice("");
                    }}
                    placeholder="Email atau NRP"
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-2 text-xs text-[#0B1938] ink-border"
                  />
                </div>

                <div>
                  <label
                    htmlFor="page-forgot-kata-unik"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Kata Unik Keamanan
                  </label>
                  <input
                    id="page-forgot-kata-unik"
                    autoComplete="off"
                    type="text"
                    required
                    minLength={6}
                    maxLength={64}
                    value={forgotKataUnik}
                    onChange={(event) => {
                      setForgotKataUnik(event.target.value);
                      setForgotError("");
                      setForgotNotice("");
                    }}
                    placeholder="Kata unik yang kamu buat saat registrasi"
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-2 text-xs text-[#0B1938] ink-border"
                  />
                  <p className="mt-1 text-[11px] text-[#3B4E73]">
                    Wajib diisi agar hanya pemilik akun yang dapat meminta reset
                    password. Tidak peka huruf besar/kecil.
                  </p>
                </div>

                {forgotError && (
                  <p
                    id="page-forgot-error"
                    role="alert"
                    className="rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]"
                  >
                    {forgotError}
                  </p>
                )}

                {forgotNotice && (
                  <p
                    role="status"
                    className="rounded-xl bg-[#CCF2EA] p-2.5 text-xs font-bold text-[#0B1938]"
                  >
                    {forgotNotice}
                  </p>
                )}

                <div className="flex flex-wrap justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMode("login");
                      setForgotError("");
                      setForgotNotice("");
                    }}
                    className="min-h-[40px] rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#0B1938] ink-border"
                  >
                    Kembali ke masuk
                  </button>
                  <button
                    type="submit"
                    disabled={isSendingReset}
                    className="pixel-action"
                  >
                    {isSendingReset
                      ? "Mengirim..."
                      : forgotNotice
                        ? "Kirim ulang tautan"
                        : "Kirim tautan reset"}
                  </button>
                </div>
              </form>
            ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setLoginError("");
                const res = await loginWithCredentials(loginEmail, loginPassword);
                if (!res.ok) {
                  setLoginError(res.error || "Login gagal.");
                }
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label
                  htmlFor="page-login-email"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Email Kampus / Email Pengurus / NRP
                </label>
                <input
                  id="page-login-email"
                  autoComplete="username"
                  type="text"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="mozakiibrahim@it.student.pens.ac.id atau NRP"
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-2 text-xs text-[#0B1938] ink-border"
                />
              </div>

              <div>
                <label
                  htmlFor="page-login-password"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Password
                </label>
                <input
                  id="page-login-password"
                  autoComplete="current-password"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-2 text-xs text-[#0B1938] ink-border"
                />
                <div className="mt-1.5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotIdentifier(loginEmail.trim());
                      setForgotKataUnik("");
                      setForgotError("");
                      setForgotNotice("");
                      setLoginError("");
                      setLoginMode("forgot");
                    }}
                    className="min-h-[34px] rounded-xl bg-[#FAD956] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border hover:bg-[#F2CC44]"
                  >
                    Lupa password?
                  </button>
                </div>
              </div>

              {loginError && (
                <p
                  role="alert"
                  className="rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]"
                >
                  {loginError}
                </p>
              )}

              <button
                type="submit"
                className="pixel-action w-full"
              >
                Masuk
              </button>
            </form>
            )}
          </div>
        </section>
      </div>
    );
  }

  const defaultDivisiId = divisions[0]?.id || "div-bph";
  const resolvedProkerDivisi = divisions.some((d) => d.id === prokerDivisi)
    ? prokerDivisi
    : defaultDivisiId;
  const resolvedMemDivisi = divisions.some((d) => d.id === memDivisi)
    ? memDivisi
    : defaultDivisiId;

  // Hak Akses Pengurus yang Sedang Login
  const role = currentUser.peran;
  const isBphFullProker =
    role === "ketua_himakala" || role === "sekretaris" || role === "bendahara";
  const isKetuaHima = role === "ketua_himakala";
  const isDivisionChair = role === "ketua_divisi";
  const allowedTabs: AdminTab[] = ["proker"];
  if (isKetuaHima || role === "ketua_divisi") allowedTabs.push("izin");
  if (isKetuaHima || role === "bendahara") allowedTabs.push("keuangan");
  if (isKetuaHima || role === "sekretaris") allowedTabs.push("dokumen", "pengurus", "pengguna");
  if (isDivisionChair) allowedTabs.push("pengurus");
  if (isKetuaHima || currentUser.divisi_slug === "medinfo") allowedTabs.push("berita");
  if (isKetuaHima || currentUser.divisi_slug === "dalam-negeri") allowedTabs.push("aspirasi");
  const enabledTabs = allowedTabs.filter((tab) => isMenuActive(`admin:${tab}`));
  const activeTab = requestedTab && enabledTabs.includes(requestedTab)
    ? requestedTab
    : enabledTabs[0] ?? "proker";
  const bebasIzinProker = canCrudProkerWithoutPermission(role);
  const lockedDivisiId = isBphFullProker
    ? resolvedProkerDivisi
    : currentDivision?.id || defaultDivisiId;

  // Filter proker yang boleh dikelola user saat ini
  const manageableProkers = prokers.filter((p) => {
    if (isBphFullProker) return true;
    return p.id_divisi === currentDivision?.id;
  });

  // Antrean perizinan untuk Ketua Divisi atau Ketua HIMAKALA
  const pendingApprovals = prokers.filter((p) => {
    if (p.status_izin !== "menunggu_izin_kabid") return false;
    if (isKetuaHima) return true;
    if (role === "ketua_divisi" && currentDivision) {
      return p.id_divisi === currentDivision.id;
    }
    return false;
  });

  const visibleProkers = filterProkerList(manageableProkers, divisions, prokerFilters);
  const visibleApprovals = filterProkerList(pendingApprovals, divisions, approvalFilters);
  const activeCandidates = isDivisionChair ? divisionStaffCandidates : users.filter((user) =>
    user.status === "aktif" && user.id !== currentUser.id && user.peran !== "ketua_himakala" && user.peran !== "admin_web");
  const candidate = activeCandidates.find((user) => user.id === selectedCandidateId);
  const appointmentRoles: PeranPengurus[] = isKetuaHima
    ? ["ketua_divisi", "pengurus_divisi", "sekretaris", "bendahara"]
    : isDivisionChair ? ["pengurus_divisi"] : ["sekretaris", "bendahara"];
  const appointmentRole = usrPeran && appointmentRoles.includes(usrPeran) ? usrPeran : appointmentRoles[0];
  const appointmentInBph = appointmentRole !== "ketua_divisi" && appointmentRole !== "pengurus_divisi";
  const appointmentDivisionId = isDivisionChair
    ? currentDivision?.id ?? ""
    : appointmentInBph ? divisions.find((division) => division.slug === "bph")?.id ?? "" : resolvedMemDivisi;
  const appointmentMembers = isDivisionChair ? members.filter((member) => member.id_divisi === currentDivision?.id) : members;
  const candidateView = dataView(isDivisionChair ? "division_staff_candidates" : "pengguna");
  const canAppointThisPeriod = !isDivisionChair || activePeriod.status_aktif;

  function startEditProker(p: Proker) {
    setEditingProkerId(p.id);
    setProkerJudul(p.judul);
    setProkerDivisi(p.id_divisi);
    setProkerPic(p.pic);
    setProkerDeskripsi(p.deskripsi);
    setProkerStatus(p.status);
    setProkerProgres(p.progres);
    prokerTitleRef.current?.focus({ preventScroll: true });
    prokerTitleRef.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }

  function resetProkerForm() {
    setEditingProkerId(null);
    setProkerJudul("");
    setProkerPic("");
    setProkerDeskripsi("");
    setProkerStatus("direncanakan");
    setProkerProgres(0);
  }

  async function handleSaveProker(e: React.FormEvent) {
    e.preventDefault();
    if (!prokerJudul.trim()) return;

    if (editingProkerId) {
      const saved = await updateProker(editingProkerId, {
        judul: prokerJudul,
        deskripsi: prokerDeskripsi,
        pic: prokerPic || currentUser?.nama || "Pengurus",
        status: prokerStatus,
        progres: prokerProgres,
      });
      if (!saved) {
        setFeedbackBanner("Proker belum tersimpan atau perubahan tidak diizinkan.");
        return;
      }
      setFeedbackBanner(
        bebasIzinProker
          ? "Proker langsung diperbarui (Tanpa Izin)."
          : "Perubahan proker diajukan dan menunggu izin Ketua Divisi."
      );
    } else {
      const saved = await createProker({
        judul: prokerJudul,
        deskripsi: prokerDeskripsi,
        tujuan: prokerDeskripsi,
        target_peserta: "Anggota HIMAKALA",
        id_divisi: lockedDivisiId,
        pic: prokerPic || currentUser?.nama || "Pengurus",
        tanggal_mulai: new Date().toISOString().slice(0, 10),
        tanggal_selesai: new Date().toISOString().slice(0, 10),
        status: prokerStatus,
        progres: prokerProgres,
      });
      if (!saved) {
        setFeedbackBanner("Proker belum tersimpan atau perubahan tidak diizinkan.");
        return;
      }
      setFeedbackBanner(
        bebasIzinProker
          ? "Proker baru langsung tayang (Tanpa Izin)."
          : "Proker baru diajukan dan menunggu izin Ketua Divisi."
      );
    }
    resetProkerForm();
  }

  return (
    <div className="pixel-page pixel-admin space-y-6">
      <section className="pixel-panel pixel-arrive" aria-labelledby="workspace-title">
        <PixelBar icon={ShieldCheck}>
          <span>Divisi {currentDivision?.nama || "BPH"}</span>
          <span>{getRoleLabel(role)}</span>
        </PixelBar>
        <div className="pixel-content pixel-workspace-heading">
          <h1 id="workspace-title" className="pixel-heading">
            Workspace Kepengurusan {currentDivision?.nama || "BPH"}
          </h1>
          <div className="pixel-permission" data-approval-required={!bebasIzinProker}>
            <span>Izin program kerja</span>
            <strong>
              {bebasIzinProker
                ? "Bisa mengelola proker langsung"
                : `Perlu persetujuan Ketua Divisi${currentDivision ? ` ${currentDivision.nama}` : ""}`}
            </strong>
          </div>
        </div>
      </section>

      {feedbackBanner && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl bg-[#CCF2EA] px-4 py-2.5 text-xs font-bold text-[#0B1938] ink-border"
        >
          <span>{feedbackBanner}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner("")}
            className="underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* TAB 1: CRUD PROKER */}
      {activeTab === "proker" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleSaveProker}
            className="ink-card space-y-3 bg-white p-5 lg:col-span-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#0B1938]">
                {editingProkerId ? "Edit Proker" : "Tambah Proker Baru"}
              </h2>
              {editingProkerId && (
                <button
                  type="button"
                  onClick={resetProkerForm}
                  className="text-xs font-bold text-[#026E9C] underline"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div>
              <label
                htmlFor="proker-divisi"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Divisi
              </label>
              <select
                id="proker-divisi"
                value={lockedDivisiId}
                disabled={!isBphFullProker}
                onChange={(e) => setProkerDivisi(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border disabled:opacity-70"
              >
                {divisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nama}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="proker-judul"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Nama Program Kerja
              </label>
              <input
                id="proker-judul"
                ref={prokerTitleRef}
                type="text"
                required
                value={prokerJudul}
                onChange={(e) => setProkerJudul(e.target.value)}
                placeholder="Nama proker..."
                className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
              />
            </div>

            <div>
              <label
                htmlFor="proker-pic"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Penanggung Jawab (PIC)
              </label>
              <input
                id="proker-pic"
                type="text"
                value={prokerPic}
                onChange={(e) => setProkerPic(e.target.value)}
                placeholder={currentUser.nama}
                className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="proker-status"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Status
                </label>
                <select
                  id="proker-status"
                  value={prokerStatus}
                  onChange={(e) =>
                    setProkerStatus(e.target.value as StatusProker)
                  }
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                >
                  <option value="direncanakan">Direncanakan</option>
                  <option value="berjalan">Berjalan</option>
                  <option value="selesai">Selesai</option>
                  <option value="batal">Dibatalkan</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="proker-progres"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Progres ({prokerProgres}%)
                </label>
                <input
                  id="proker-progres"
                  type="number"
                  min={0}
                  max={100}
                  value={prokerProgres}
                  onChange={(e) => setProkerProgres(Number(e.target.value))}
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="proker-desc"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Deskripsi Singkat
              </label>
              <textarea
                id="proker-desc"
                rows={2}
                value={prokerDeskripsi}
                onChange={(e) => setProkerDeskripsi(e.target.value)}
                placeholder="Ringkasan perkembangan proker..."
                className="mt-1 w-full rounded-xl bg-[#F5F8FC] p-2.5 text-xs text-[#0B1938] ink-border"
              />
            </div>

            <button
              type="submit"
              className="inline-flex w-full min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#026E9C] px-4 py-2 text-xs font-bold text-white ink-border"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {bebasIzinProker
                ? editingProkerId
                  ? "Simpan Perubahan (Tanpa Izin)"
                  : "Tambah Proker (Tanpa Izin)"
                : editingProkerId
                ? "Ajukan Update ke Ketua Divisi"
                : "Ajukan Proker ke Ketua Divisi"}
            </button>
          </form>

          <div className="ink-card space-y-3 bg-white p-5 lg:col-span-7">
            <h2 className="font-display text-base font-bold text-[#0B1938]">
              Daftar Proker
            </h2>
            <ProkerListFilters
              listName="program kerja"
              placeholder="Judul, PIC, atau divisi"
              filters={prokerFilters}
              onChange={setProkerFilters}
              total={manageableProkers.length}
              found={visibleProkers.length}
            />

            {visibleProkers.length === 0 ? (
              <p className="rounded-xl bg-[#F5F8FC] p-6 text-center text-xs text-[#3B4E73] ink-border">
                {manageableProkers.length === 0
                  ? "Belum ada program kerja. Silakan tambahkan melalui formulir."
                  : "Tidak ada program kerja yang cocok dengan pencarian atau filter."}
              </p>
            ) : (
              <div className="space-y-2.5">
                {visibleProkers.map((p) => {
                  const div = divisions.find((d) => d.id === p.id_divisi);
                  return (
                    <div
                      key={p.id}
                      className="rounded-2xl bg-[#F5F8FC] p-3.5 ink-border"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-full bg-[#0B1938] px-2.5 py-0.5 text-[10px] font-bold text-white">
                              {div?.nama || "Divisi"}
                            </span>
                            {p.status_izin === "menunggu_izin_kabid" ? (
                              <span className="rounded-full bg-[#FAD956] px-2.5 py-0.5 text-[10px] font-bold text-[#0B1938] ink-border">
                                Menunggu Izin Ketua Divisi ({p.aksi_pengajuan})
                              </span>
                            ) : (
                              <span className="rounded-full bg-[#CCF2EA] px-2.5 py-0.5 text-[10px] font-bold text-[#0B1938] ink-border">
                                Aktif / Disetujui
                              </span>
                            )}
                          </div>
                          <p className="mt-1 font-display text-sm font-bold text-[#0B1938]">
                            {p.judul}
                          </p>
                          <p className="text-[11px] text-[#3B4E73]">
                            PIC: {p.pic} • Progres: {p.progres}% ({p.status})
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditProker(p)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-white px-2.5 py-1 text-xs font-bold text-[#0B1938] ink-border hover:bg-[#FAD956]"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!(await deleteProker(p.id))) {
                                setFeedbackBanner("Penghapusan proker gagal atau tidak diizinkan.");
                                return;
                              }
                              setFeedbackBanner(
                                bebasIzinProker
                                  ? "Proker dihapus."
                                  : "Penghapusan proker diajukan ke Ketua Divisi."
                              );
                            }}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#FEE2E2] px-2.5 py-1 text-xs font-bold text-[#0B1938] ink-border"
                          >
                            <Trash2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Hapus
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PERIZINAN PROKER DIVISI (KHUSUS KETUA DIVISI & KETUA HIMAKALA) */}
      {activeTab === "izin" && (
        <div className="ink-card space-y-3 bg-white p-5">
          <h2 className="font-display text-base font-bold text-[#0B1938]">
            Antrean Perizinan CRUD Proker Pengurus Divisi
          </h2>
          <ProkerListFilters
            listName="pengajuan izin"
            placeholder="Judul, pengusul, PIC, atau divisi"
            filters={approvalFilters}
            onChange={setApprovalFilters}
            total={pendingApprovals.length}
            found={visibleApprovals.length}
          />

          {visibleApprovals.length === 0 ? (
            <p className="rounded-xl bg-[#F5F8FC] p-6 text-center text-xs text-[#3B4E73] ink-border">
              {pendingApprovals.length === 0
                ? "Tidak ada pengajuan CRUD proker yang menunggu perizinan."
                : "Tidak ada pengajuan yang cocok dengan pencarian atau filter."}
            </p>
          ) : (
            <div className="space-y-2.5">
              {visibleApprovals.map((p) => {
                const div = divisions.find((d) => d.id === p.id_divisi);
                return (
                  <div
                    key={p.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl bg-[#FAD956]/50 p-4 ink-border sm:flex-row sm:items-center"
                  >
                    <div>
                      <span className="rounded-full bg-[#0B1938] px-2.5 py-0.5 text-[10px] font-bold text-white">
                        {div?.nama} • Pengajuan:{" "}
                        {p.aksi_pengajuan?.toUpperCase()}
                      </span>
                      <p className="mt-1 font-display text-sm font-bold text-[#0B1938]">
                        {p.judul} ({p.progres}% • {p.status})
                      </p>
                      <p className="text-xs text-[#3B4E73]">
                        Diajukan oleh: {p.pengusul_nama || "Pengurus Divisi"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!(await approveProkerPermission(p.id))) {
                            setFeedbackBanner("Persetujuan gagal atau tidak diizinkan.");
                            return;
                          }
                          setFeedbackBanner(
                            `Pengajuan proker "${p.judul}" telah disetujui.`
                          );
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#CCF2EA] px-3.5 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Beri Izin
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!(await rejectProkerPermission(p.id))) {
                            setFeedbackBanner("Penolakan gagal atau tidak diizinkan.");
                            return;
                          }
                          setFeedbackBanner(
                            `Pengajuan proker "${p.judul}" ditolak.`
                          );
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#FEE2E2] px-3.5 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Tolak
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: KEUANGAN & ANGGARAN (BPH BENDAHARA & KETUA HIMAKALA) */}
      {activeTab === "keuangan" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!budgetProkerId) return;
              const saved = await upsertBudgetByTreasurer({
                id_proker: budgetProkerId,
                rencana: budgetRencana,
                realisasi: budgetRealisasi,
                keterangan: budgetKeterangan,
              });
              if (!saved) {
                setFeedbackBanner("Anggaran belum tersimpan atau perubahan tidak diizinkan.");
                return;
              }
              setBudgetKeterangan("");
              setFeedbackBanner("Data anggaran berhasil disimpan.");
            }}
            className="ink-card space-y-3 bg-white p-5 lg:col-span-5"
          >
            <h2 className="font-display text-base font-bold text-[#0B1938]">
              Input Kas &amp; Anggaran Proker
            </h2>
            <div>
              <label
                htmlFor="ang-proker"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Pilih Proker
              </label>
              <select
                id="ang-proker"
                value={budgetProkerId}
                onChange={(e) => setBudgetProkerId(e.target.value)}
                required
                className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
              >
                <option value="">-- Pilih Proker --</option>
                {prokers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.judul}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="ang-rencana"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Rencana (Rp)
                </label>
                <input
                  id="ang-rencana"
                  type="number"
                  min={0}
                  value={budgetRencana}
                  onChange={(e) => setBudgetRencana(Number(e.target.value))}
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                />
              </div>
              <div>
                <label
                  htmlFor="ang-realisasi"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Realisasi (Rp)
                </label>
                <input
                  id="ang-realisasi"
                  type="number"
                  min={0}
                  value={budgetRealisasi}
                  onChange={(e) => setBudgetRealisasi(Number(e.target.value))}
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="ang-ket"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Keterangan Penggunaan
              </label>
              <input
                id="ang-ket"
                type="text"
                value={budgetKeterangan}
                onChange={(e) => setBudgetKeterangan(e.target.value)}
                placeholder="Rincian kas..."
                className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[40px] rounded-xl bg-[#026E9C] px-4 py-2 text-xs font-bold text-white ink-border"
            >
              Simpan Anggaran
            </button>
          </form>

          <div className="ink-card space-y-2.5 bg-white p-5 lg:col-span-7">
            <h2 className="font-display text-base font-bold text-[#0B1938]">
              Daftar Anggaran ({budgets.length})
            </h2>
            {budgets.length === 0 ? (
              <p className="rounded-xl bg-[#F5F8FC] p-6 text-center text-xs text-[#3B4E73] ink-border">
                Belum ada data anggaran. Tambahkan proker terlebih dahulu lalu
                input anggarannya.
              </p>
            ) : (
              budgets.map((b) => {
                const prok = prokers.find((p) => p.id === b.id_proker);
                return (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded-2xl bg-[#F5F8FC] p-3.5 ink-border"
                  >
                    <div>
                      <p className="font-display text-sm font-bold text-[#0B1938]">
                        {prok?.judul || "Proker"}
                      </p>
                      <p className="text-xs text-[#3B4E73]">
                        Rencana: {formatRupiah(b.rencana)} • Realisasi:{" "}
                        {formatRupiah(b.realisasi)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteBudget(b.id)}
                      className="rounded-xl bg-[#FEE2E2] px-2.5 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                    >
                      Hapus
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: DOKUMEN & SK (BPH SEKRETARIS & KETUA HIMAKALA) */}
      {activeTab === "dokumen" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!docJudul.trim()) return;
              const saved = await uploadDocument({
                judul: docJudul,
                kategori: docKategori,
                nomor_dokumen: docNomor || "001/HIMAKALA/2026",
                ringkasan: docJudul,
                visibilitas: docVisibilitas,
              });
              if (!saved) {
                setFeedbackBanner("Dokumen belum tersimpan atau perubahan tidak diizinkan.");
                return;
              }
              setDocJudul("");
              setDocNomor("");
              setFeedbackBanner("Dokumen ditambahkan.");
            }}
            className="ink-card space-y-3 bg-white p-5 lg:col-span-5"
          >
            <h2 className="font-display text-base font-bold text-[#0B1938]">
              Tambah Dokumen / SK
            </h2>
            <div>
              <label
                htmlFor="doc-judul"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Judul Dokumen
              </label>
              <input
                id="doc-judul"
                type="text"
                required
                value={docJudul}
                onChange={(e) => setDocJudul(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="doc-kat"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Kategori
                </label>
                <select
                  id="doc-kat"
                  value={docKategori}
                  onChange={(e) =>
                    setDocKategori(e.target.value as KategoriDokumen)
                  }
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                >
                  <option value="AD_ART">AD/ART</option>
                  <option value="SK">SK</option>
                  <option value="LPJ">LPJ</option>
                  <option value="NOTULEN">Notulen</option>
                  <option value="SOP_PEDOMAN">SOP</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="doc-vis"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Akses
                </label>
                <select
                  id="doc-vis"
                  value={docVisibilitas}
                  onChange={(e) =>
                    setDocVisibilitas(e.target.value as VisibilitasDokumen)
                  }
                  className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                >
                  <option value="publik">Publik</option>
                  <option value="internal">Internal</option>
                </select>
              </div>
            </div>
            <div>
              <label
                htmlFor="doc-no"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Nomor Surat
              </label>
              <input
                id="doc-no"
                type="text"
                value={docNomor}
                onChange={(e) => setDocNomor(e.target.value)}
                placeholder="001/SK/HIMAKALA/2026"
                className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[40px] rounded-xl bg-[#026E9C] px-4 py-2 text-xs font-bold text-white ink-border"
            >
              Simpan Dokumen
            </button>
          </form>

          <div className="ink-card space-y-2.5 bg-white p-5 lg:col-span-7">
            <h2 className="font-display text-base font-bold text-[#0B1938]">
              Daftar Dokumen ({documents.length})
            </h2>
            {documents.length === 0 ? (
              <p className="rounded-xl bg-[#F5F8FC] p-6 text-center text-xs text-[#3B4E73] ink-border">
                Belum ada dokumen yang diunggah.
              </p>
            ) : (
              documents.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-2xl bg-[#F5F8FC] p-3.5 ink-border"
                >
                  <div>
                    <p className="font-display text-sm font-bold text-[#0B1938]">
                      {d.judul}
                    </p>
                    <p className="text-xs text-[#3B4E73]">
                      {d.kategori} • {d.nomor_dokumen} ({d.visibilitas})
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const saved = await toggleDocumentVisibility(d.id);
                        setFeedbackBanner(saved ? "Visibilitas dokumen diperbarui." : "Visibilitas dokumen belum berubah.");
                      }}
                      className="rounded-xl bg-white px-2.5 py-1 text-xs font-bold text-[#0B1938] ink-border"
                    >
                      Ubah Visibilitas
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDocument(d.id)}
                      className="rounded-xl bg-[#FEE2E2] px-2.5 py-1 text-xs font-bold text-[#0B1938] ink-border"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 5: PENGANGKATAN PENGURUS DARI ANGGOTA AKTIF */}
      {activeTab === "pengurus" && (
        <>
          {!canManageMembership && !isDivisionChair ? (
            <div className="pixel-panel pixel-content pixel-arrive pixel-access-denied">
              <h2 className="pixel-panel-title flex items-start gap-2">
                <LockKeyhole className="shrink-0" size={22} aria-hidden="true" />
                Akses pengangkatan pengurus dibatasi
              </h2>
              <p className="mt-1 text-xs text-[#0B1938]">
                Gunakan akun dengan hak pengangkatan sesuai peran kepengurusan.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setMemError("");
                  if (!candidate) {
                    setMemError(
                      "Pilih calon pengurus dari daftar Anggota Aktif HIMAKALA terlebih dahulu."
                    );
                    return;
                  }
                  if (!memJabatan.trim()) {
                    setMemError("Jabatan kepengurusan wajib diisi.");
                    return;
                  }
                  const res = await appointMemberAsPengurus({
                    userId: candidate.id,
                    peran: appointmentRole,
                    id_divisi: appointmentDivisionId,
                    jabatan: memJabatan,
                    prodi: memProdi,
                  });
                  if (!res.ok) {
                    setMemError(res.error || "Gagal mengangkat pengurus.");
                    return;
                  }
                  setSelectedCandidateId("");
                  setMemJabatan("");
                  setFeedbackBanner(
                    "Anggota Aktif berhasil diangkat menjadi Pengurus HIMAKALA."
                  );
                }}
                className="ink-card space-y-3 bg-white p-5 lg:col-span-5"
              >
                <h2 className="font-display text-base font-bold text-[#0B1938]">
                  {isDivisionChair ? "Angkat Staf Divisi" : "Angkat Pengurus dari Anggota Aktif"}
                </h2>
                <p className="rounded-xl bg-[#C8ECFA] p-3 text-xs font-medium text-[#0B1938] ink-border">
                  {isKetuaHima
                    ? "Utamakan pengangkatan ketua divisi. Ketua HIMAKALA dapat membantu mengangkat staf bila diperlukan."
                    : isDivisionChair
                      ? "Bila diperlukan, pilih anggota aktif untuk menjadi staf di divisi Anda pada periode aktif."
                      : "Pilih anggota aktif untuk jabatan Sekretaris atau Bendahara BPH."}
                </p>

                <div>
                  <label
                    htmlFor="mem-kandidat"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Pilih Anggota Aktif HIMAKALA
                  </label>
                  <select
                    id="mem-kandidat"
                    value={candidate?.id ?? ""}
                    aria-describedby={candidate ? "mem-kandidat-detail" : undefined}
                    onChange={(e) => {
                      const uid = e.target.value;
                      setSelectedCandidateId(uid);
                      const found = activeCandidates.find((u) => u.id === uid);
                      setMemProdi(found?.prodi ?? "Teknik Informatika");
                    }}
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                  >
                    <option value="" disabled>Pilih anggota aktif</option>
                    {activeCandidates.map((u) => (
                      <option key={u.id} value={u.id}>
                          {u.nrp ? `${u.nrp} • ${u.nama}` : u.email ? `${u.nama} • ${u.email}` : u.nama}
                      </option>
                    ))}
                  </select>
                  {candidate && (
                    <p id="mem-kandidat-detail" className="mt-1 text-xs text-[#3B4E73] [overflow-wrap:anywhere]">
                      {candidate.nama} • NRP {candidate.nrp || "-"}{candidate.email && ` • ${candidate.email}`}
                    </p>
                  )}
                  {candidateView.state === "loading" && <p role="status" className="mt-1 text-xs">Memuat calon pengurus…</p>}
                  {candidateView.state === "error" && (
                    <p className="mt-1 text-xs">
                      Daftar calon gagal dimuat. <button type="button" className="font-bold underline" onClick={candidateView.onRetry}>Coba lagi</button>
                    </p>
                  )}
                  {candidateView.state === "normal" && activeCandidates.length === 0 && (
                    <p className="mt-1 text-xs">Belum ada anggota aktif yang bisa dipilih.</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="mem-peran"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Peran Kepengurusan
                  </label>
                  <select
                    id="mem-peran"
                    value={appointmentRole}
                    disabled={isDivisionChair}
                    onChange={(e) =>
                      setUsrPeran(
                        e.target.value as PeranPengurus
                      )
                    }
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                  >
                    {appointmentRoles.map((item) => (
                      <option key={item} value={item}>
                        {item === "pengurus_divisi" && isKetuaHima ? "Staf Divisi (opsional)" : getRoleLabel(item)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="mem-divisi"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Divisi Penempatan
                  </label>
                  <select
                    id="mem-divisi"
                    value={appointmentDivisionId}
                    disabled={isDivisionChair || appointmentInBph}
                    onChange={(e) => setMemDivisi(e.target.value)}
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border disabled:opacity-70"
                  >
                    {divisions.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nama}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="mem-jabatan"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Jabatan Kepengurusan
                  </label>
                  <input
                    id="mem-jabatan"
                    type="text"
                    required
                    value={memJabatan}
                    onChange={(e) => setMemJabatan(e.target.value)}
                    placeholder="Contoh: Ketua Divisi RSTEK / Staf Luar Negeri"
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                  />
                </div>

                <div>
                  <label
                    htmlFor="mem-prodi"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Program Studi
                  </label>
                  <select
                    id="mem-prodi"
                    value={memProdi}
                    onChange={(e) =>
                      setMemProdi(e.target.value as ProdiLamongan)
                    }
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
                  >
                    <option value="Teknik Informatika">
                      Teknik Informatika
                    </option>
                    <option value="Multimedia Broadcasting">
                      Multimedia Broadcasting
                    </option>
                  </select>
                </div>

                {memError && (
                  <p
                    role="alert"
                    className="rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]"
                  >
                    {memError}
                  </p>
                )}
                {!canAppointThisPeriod && <p className="text-xs">Pilih periode aktif untuk mengangkat staf.</p>}

                <button
                  type="submit"
                  disabled={!candidate || !appointmentDivisionId || !canAppointThisPeriod || candidateView.state !== "normal"}
                  className="w-full min-h-[40px] rounded-xl bg-[#026E9C] px-4 py-2 text-xs font-bold text-white ink-border hover:bg-[#01587E] disabled:opacity-60"
                >
                  Tetapkan Sebagai Pengurus
                </button>
              </form>

              <div className="ink-card space-y-2.5 bg-white p-5 lg:col-span-7">
                <h2 className="font-display text-base font-bold text-[#0B1938]">
                  Daftar Pengurus Terverifikasi ({appointmentMembers.length})
                </h2>
                {appointmentMembers.length === 0 ? (
                  <p className="rounded-xl bg-[#F5F8FC] p-6 text-center text-xs text-[#3B4E73] ink-border">
                    Belum ada pengurus yang diangkat pada struktur periode ini.
                    Pilih dari daftar Anggota Aktif di sebelah kiri.
                  </p>
                ) : (
                  appointmentMembers.map((m) => {
                    const div = divisions.find((d) => d.id === m.id_divisi);
                    return (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F5F8FC] p-3.5 ink-border"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-[#0B1938] px-2.5 py-0.5 text-[10px] font-bold text-white">
                              Divisi {div?.nama || "BPH"}
                            </span>
                            <span className="rounded-full bg-[#CCF2EA] px-2.5 py-0.5 text-[10px] font-bold text-[#0B1938] ink-border">
                              Anggota Aktif
                            </span>
                          </div>
                          <p className="mt-1 font-display text-sm font-bold text-[#0B1938]">
                            {m.nama}{" "}
                            {m.nrp && (
                              <span className="text-xs font-semibold text-[#3B4E73]">
                                (NRP: {m.nrp})
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[#3B4E73]">
                            {m.jabatan} • {m.prodi}
                            {m.email ? ` • ${m.email}` : ""}
                            {m.no_wa ? ` • WA: ${m.no_wa}` : ""}
                          </p>
                        </div>
                        {canManageMembership && <button
                          type="button"
                          onClick={async () => {
                            const removed = await deleteMember(m.id);
                            setFeedbackBanner(removed ? "Pengurus diberhentikan." : "Pengurus tidak dapat diberhentikan.");
                          }}
                          className="rounded-xl bg-[#FEE2E2] px-2.5 py-1 text-xs font-bold text-[#0B1938] ink-border"
                        >
                          Berhentikan
                        </button>}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 6: PUBLIKASI BERITA (MEDINFO & KETUA HIMAKALA) */}
      {activeTab === "berita" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newsJudul.trim()) return;
              const saved = await createNewsArticle({
                judul: newsJudul,
                ringkasan: newsIsi.slice(0, 100),
                isi: newsIsi,
                kategori: newsKategori,
              }, newsFoto ?? undefined);
              if (!saved) {
                setFeedbackBanner("Berita belum tersimpan atau perubahan tidak diizinkan.");
                return;
              }
              setNewsJudul("");
              setNewsIsi("");
              setNewsFoto(null);
              if (newsFotoInput.current) newsFotoInput.current.value = "";
              setFeedbackBanner("Berita diterbitkan.");
            }}
            className="ink-card space-y-3 bg-white p-5 lg:col-span-5"
          >
            <h2 className="font-display text-base font-bold text-[#0B1938]">
              Terbitkan Berita Medinfo
            </h2>
            <div>
              <label
                htmlFor="news-judul"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Judul Berita
              </label>
              <input
                id="news-judul"
                type="text"
                required
                value={newsJudul}
                onChange={(e) => setNewsJudul(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
              />
            </div>
            <div>
              <label
                htmlFor="news-kat"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Kategori
              </label>
              <select
                id="news-kat"
                value={newsKategori}
                onChange={(e) =>
                  setNewsKategori(e.target.value as Berita["kategori"])
                }
                className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs font-bold text-[#0B1938] ink-border"
              >
                <option value="Kegiatan">Kegiatan</option>
                <option value="Pengumuman">Pengumuman</option>
                <option value="Prestasi">Prestasi</option>
                <option value="Transparansi">Transparansi</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="news-isi"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Isi Berita
              </label>
              <textarea
                id="news-isi"
                rows={3}
                required
                value={newsIsi}
                onChange={(e) => setNewsIsi(e.target.value)}
                className="mt-1 w-full rounded-xl bg-[#F5F8FC] p-2.5 text-xs text-[#0B1938] ink-border"
              />
            </div>
            <div>
              <label
                htmlFor="news-foto"
                className="block text-xs font-bold text-[#0B1938]"
              >
                Foto Berita (opsional)
              </label>
              <input
                id="news-foto"
                ref={newsFotoInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setNewsFoto(e.target.files?.[0] ?? null)}
                className="mt-1 w-full rounded-xl bg-[#F5F8FC] p-2 text-xs text-[#0B1938] ink-border"
              />
              <p className="mt-1 text-[11px] text-[#3B4E73]">
                JPG, PNG, atau WebP, maksimal 2 MB. Biarkan kosong jika belum ada foto.
              </p>
            </div>
            <button
              type="submit"
              className="w-full min-h-[40px] rounded-xl bg-[#026E9C] px-4 py-2 text-xs font-bold text-white ink-border"
            >
              Terbitkan
            </button>
          </form>

          <div className="ink-card space-y-2.5 bg-white p-5 lg:col-span-7">
            <h2 className="font-display text-base font-bold text-[#0B1938]">
              Daftar Berita ({newsList.length})
            </h2>
            {newsList.length === 0 ? (
              <p className="rounded-xl bg-[#F5F8FC] p-6 text-center text-xs text-[#3B4E73] ink-border">
                Belum ada berita.
              </p>
            ) : (
              newsList.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between rounded-2xl bg-[#F5F8FC] p-3.5 ink-border"
                >
                  <div>
                    <p className="font-display text-sm font-bold text-[#0B1938]">
                      {n.judul}
                    </p>
                    <p className="text-xs text-[#3B4E73]">
                      {n.kategori} • {n.tanggal}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteNewsArticle(n.id)}
                    className="rounded-xl bg-[#FEE2E2] px-2.5 py-1 text-xs font-bold text-[#0B1938] ink-border"
                  >
                    Hapus
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="ink-card space-y-2.5 bg-white p-5 lg:col-span-12">
            <h2 className="font-display text-base font-bold text-[#0B1938]">
              Foto Galeri Dokumentasi ({gallery.length})
            </h2>
            {gallery.length === 0 ? (
              <p className="rounded-xl bg-[#F5F8FC] p-6 text-center text-xs text-[#3B4E73] ink-border">
                Belum ada dokumentasi kegiatan.
              </p>
            ) : (
              gallery.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F5F8FC] p-3.5 ink-border"
                >
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-[#0B1938]">
                      {item.judul_kegiatan}
                    </p>
                    <p className="text-xs text-[#3B4E73]">
                      {item.divisi_nama} • {item.tanggal}
                    </p>
                    {item.foto_url && (
                      <img
                        src={item.foto_url}
                        alt=""
                        loading="lazy"
                        className="mt-2 h-16 w-24 rounded-lg object-cover ink-border"
                      />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer rounded-xl bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1938] ink-border hover:bg-[#FAD956]">
                      {item.foto_url ? "Ganti foto" : "Unggah foto"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={async (event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (!file) return;
                          const result = await uploadGalleryPhoto(item.id, file);
                          setFeedbackBanner(
                            result.ok
                              ? "Foto kegiatan tersimpan."
                              : result.error || "Foto gagal diunggah.",
                          );
                        }}
                      />
                    </label>
                    {item.foto_url && (
                      <button
                        type="button"
                        onClick={async () => {
                          const result = await removeGalleryPhoto(item.id);
                          setFeedbackBanner(
                            result.ok
                              ? "Foto kegiatan dihapus."
                              : result.error || "Foto gagal dihapus.",
                          );
                        }}
                        className="rounded-xl bg-[#FEE2E2] px-2.5 py-1 text-xs font-bold text-[#0B1938] ink-border"
                      >
                        Hapus foto
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 7: ASPIRASI INTERNAL (DALAM NEGERI & KETUA HIMAKALA) */}
      {activeTab === "aspirasi" && (
        <div className="ink-card space-y-3 bg-white p-5">
          <h2 className="font-display text-base font-bold text-[#0B1938]">
            Daftar Aspirasi Anggota ({aspirations.length})
          </h2>
          {aspirations.length === 0 ? (
            <p className="rounded-xl bg-[#F5F8FC] p-6 text-center text-xs text-[#3B4E73] ink-border">
              Belum ada aspirasi yang dikirimkan anggota.
            </p>
          ) : (
            aspirations.map((asp) => (
              <div
                key={asp.id}
                className="rounded-2xl bg-[#F5F8FC] p-4 ink-border"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 font-display text-sm font-bold text-[#0B1938] [overflow-wrap:anywhere]">
                    {asp.nomor_pelacakan} ({asp.kategori})
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteAspiration(asp.id)}
                    className="shrink-0 text-xs font-bold text-[#026E9C] underline max-md:min-h-[44px] max-md:min-w-[44px]"
                  >
                    Hapus
                  </button>
                </div>
                <p className="mt-1 text-xs text-[#0B1938]">{asp.isi}</p>
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                  <label htmlFor={`resp-${asp.id}`} className="sr-only">
                    Tanggapan
                  </label>
                  <input
                    id={`resp-${asp.id}`}
                    type="text"
                    value={aspResponseMap[asp.id] ?? asp.tanggapan ?? ""}
                    onChange={(e) =>
                      setAspResponseMap((prev) => ({
                        ...prev,
                        [asp.id]: e.target.value,
                      }))
                    }
                    placeholder="Tulis tanggapan..."
                    className="flex-1 min-h-[38px] rounded-xl bg-white px-3 py-1.5 text-xs ink-border"
                  />
                  {(["diproses", "selesai"] as StatusAspirasi[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={async () => {
                        const saved = await respondToAspiration(
                          asp.id,
                          st,
                          aspResponseMap[asp.id] ?? asp.tanggapan ?? "Ditindaklanjuti."
                        );
                        setFeedbackBanner(saved ? "Tanggapan aspirasi disimpan." : "Tanggapan belum tersimpan atau perubahan tidak diizinkan.");
                      }}
                      className="min-h-[38px] rounded-xl bg-[#0B1938] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Set {st}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 8: TAMBAH & KELOLA ANGGOTA AKTIF HIMAKALA (KHUSUS KETUA & SEKRETARIS) */}
      {activeTab === "pengguna" && (
        <>
          {!canManageMembership ? (
            <div className="pixel-panel pixel-content pixel-arrive pixel-access-denied">
              <h2 className="pixel-panel-title flex items-start gap-2">
                <LockKeyhole className="shrink-0" size={22} aria-hidden="true" />
                Akses khusus Ketua HIMAKALA dan Sekretaris
              </h2>
              <p className="mt-1 text-xs text-[#0B1938]">
                Hanya Ketua HIMAKALA dan Sekretaris yang berwenang menambahkan
                dan mengelola data Anggota Aktif HIMAKALA.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (isRegisteringMember) return;
                  setUsrError("");
                  setFeedbackBanner("");
                  const result = await saveMember({
                    nama: usrNama,
                    nrp: usrNrp,
                    no_wa: usrWa,
                    email: usrEmail,
                    password: usrPassword,
                    confirmPassword: usrConfirmPassword,
                    kata_unik: usrKataUnik,
                    autoLogin: false,
                  }, registerMemberAccount);
                  if (!result) return;
                  if (!result.ok) {
                    setUsrError(result.error);
                    return;
                  }
                  setUsrNama("");
                  setUsrNrp("");
                  setUsrWa("");
                  setUsrEmail("");
                  setUsrPassword("");
                  setUsrConfirmPassword("");
                  setUsrKataUnik("");
                  setFeedbackBanner("Anggota Aktif HIMAKALA berhasil ditambahkan.");
                }}
                aria-busy={isRegisteringMember}
                className="ink-card bg-white p-5 lg:col-span-5"
              >
                <fieldset disabled={isRegisteringMember} className="min-w-0 space-y-3">
                  <h2 className="font-display text-base font-bold text-[#0B1938]">
                    Tambah Anggota Aktif HIMAKALA
                  </h2>
                  <p className="text-xs text-[#3B4E73]">
                    Khusus Ketua &amp; Sekretaris: Daftarkan mahasiswa sebagai{" "}
                    <strong className="text-[#0B1938]">
                      Anggota Aktif HIMAKALA
                    </strong>{" "}
                    sebelum diangkat menjadi Pengurus.
                  </p>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="usr-nrp"
                        className="block text-xs font-bold text-[#0B1938]"
                      >
                        NRP Mahasiswa
                      </label>
                      <input
                        id="usr-nrp"
                        type="text"
                        required
                        value={usrNrp}
                        onChange={(e) => setUsrNrp(e.target.value)}
                        placeholder="3125500001"
                        className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="usr-wa"
                        className="block text-xs font-bold text-[#0B1938]"
                      >
                        No. WhatsApp
                      </label>
                      <input
                        id="usr-wa"
                        type="tel"
                        required
                        value={usrWa}
                        onChange={(e) => setUsrWa(e.target.value)}
                        placeholder="081234567890"
                        className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="usr-email"
                      className="block text-xs font-bold text-[#0B1938]"
                    >
                      Email Kampus PENS
                    </label>
                    <input
                      id="usr-email"
                      type="email"
                      required
                      value={usrEmail}
                      onChange={(e) => setUsrEmail(e.target.value)}
                      placeholder="mozakiibrahim@it.student.pens.ac.id"
                      className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="usr-nama"
                      className="block text-xs font-bold text-[#0B1938]"
                    >
                      Nama Lengkap
                    </label>
                    <input
                      id="usr-nama"
                      type="text"
                      value={usrNama}
                      onChange={(e) => setUsrNama(e.target.value)}
                      placeholder="Mozaki Ibrahim"
                      className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="usr-kata-unik"
                      className="block text-xs font-bold text-[#0B1938]"
                    >
                      Kata Unik Keamanan
                    </label>
                    <input
                      id="usr-kata-unik"
                      type="text"
                      required
                      minLength={6}
                      maxLength={64}
                      value={usrKataUnik}
                      onChange={(e) => setUsrKataUnik(e.target.value)}
                      autoComplete="off"
                      placeholder="Contoh: kucingoren2019"
                      className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                    />
                    <p className="mt-1 text-[11px] text-[#3B4E73]">
                      Wajib diingat oleh anggota. Dipakai untuk verifikasi saat
                      lupa password, minimal 6 karakter, dan tidak boleh sama
                      dengan password.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="usr-pass"
                        className="block text-xs font-bold text-[#0B1938]"
                      >
                        Password
                      </label>
                      <input
                        id="usr-pass"
                        type="password"
                        required
                        value={usrPassword}
                        onChange={(e) => setUsrPassword(e.target.value)}
                        placeholder="Min. 6 karakter"
                        className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="usr-pass2"
                        className="block text-xs font-bold text-[#0B1938]"
                      >
                        Ulangi Password
                      </label>
                      <input
                        id="usr-pass2"
                        type="password"
                        required
                        value={usrConfirmPassword}
                        onChange={(e) => setUsrConfirmPassword(e.target.value)}
                        placeholder="Ketik ulang password"
                        className="mt-1 w-full min-h-[40px] rounded-xl bg-[#F5F8FC] px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                      />
                    </div>
                  </div>

                  {usrError && (
                    <p
                      role="alert"
                      className="rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]"
                    >
                      {usrError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full min-h-[40px] rounded-xl bg-[#026E9C] px-4 py-2 text-xs font-bold text-white ink-border hover:bg-[#01587E]"
                  >
                    {isRegisteringMember ? "Menyimpan anggota…" : "Simpan Anggota Aktif"}
                  </button>
                </fieldset>
              </form>

              <div className="ink-card space-y-2.5 bg-white p-5 lg:col-span-7">
                <h2 className="font-display text-base font-bold text-[#0B1938]">
                  Daftar Anggota &amp; Pengurus HIMAKALA ({users.length})
                </h2>
                {users.map((u) => (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F5F8FC] p-3.5 ink-border"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ink-border ${
                            u.status === "aktif"
                              ? "bg-[#CCF2EA] text-[#0B1938]"
                              : "bg-[#FEE2E2] text-[#0B1938]"
                          }`}
                        >
                          {u.status === "aktif"
                            ? "Anggota Aktif"
                            : "Nonaktif"}
                        </span>
                        <span className="rounded-full bg-[#FAD956] px-2.5 py-0.5 text-[10px] font-bold text-[#0B1938] ink-border">
                          {getRoleLabel(u.peran)}
                        </span>
                      </div>
                      <p className="mt-1 font-display text-sm font-bold text-[#0B1938] [overflow-wrap:anywhere]">
                        {u.nama} ({u.email})
                      </p>
                      <p className="text-xs text-[#3B4E73]">
                        NRP: <strong>{u.nrp || "-"}</strong> • WA:{" "}
                        <strong>{u.no_wa || "-"}</strong> • Divisi:{" "}
                        <strong>{u.divisi_slug || "Anggota Biasa"}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await toggleMemberActiveStatus(u.id);
                          if (res.ok) {
                            setFeedbackBanner(
                              `Status keanggotaan ${u.nama} diperbarui.`
                            );
                          }
                        }}
                        className="rounded-xl bg-white px-2.5 py-1 text-xs font-bold text-[#0B1938] ink-border hover:bg-[#FAD956]"
                      >
                        {u.status === "aktif" ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const result = await deleteUserAccount(u.id);
                          setFeedbackBanner(result.ok ? "Akun anggota dihapus." : result.error || "Akun tidak dapat dihapus.");
                        }}
                        className="rounded-xl bg-[#FEE2E2] px-2.5 py-1 text-xs font-bold text-[#0B1938] ink-border"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
