import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowUpRight,
  CheckSquare,
  ChevronDown,
  FileText,
  FolderKanban,
  Menu,
  LogOut,
  History,
  ListChecks,
  MailCheck,
  MessageSquarePlus,
  Newspaper,
  ShieldCheck,
  Settings,
  UserRound,
  Users,
  Wallet,
  X,
} from "lucide-react";
import himakalaLogo from "@/assets/himakala-logo.png";
import pensLogo from "@/assets/pens-logo.png";
import { InitialAvatar } from "@/components/shared/DataStateView";
import { useConfirmedSubmission } from "@/hooks/use-confirmed-submission";
import { adminMenuKey, applyMenuConfig } from "@/lib/menu-config";
import { cn, getRoleLabel } from "@/lib/utils";
import { requestPasswordReset } from "@/services/member-auth";
import {
  useHimakalaStore,
  type UIStateSimulation,
} from "@/services/himakala-store";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

const PUBLIC_NAV_ITEMS = [
  { to: "/", label: "Beranda", key: "publik:beranda" },
  { to: "/organisasi", label: "Organisasi", key: "publik:organisasi" },
  { to: "/proker", label: "Program kerja", key: "publik:proker" },
  { to: "/transparansi", label: "Transparansi", key: "publik:transparansi" },
  { to: "/berita", label: "Berita & galeri", key: "publik:berita" },
  { to: "/aspirasi", label: "Aspirasi", key: "publik:aspirasi" },
];

export function AppShell({
  children,
}: {
  children: (
    openRegistration: () => void,
    openLogin: () => void
  ) => React.ReactNode;
}) {
  const {
    prokers,
    uiState,
    setUiState,
    currentUser,
    isKepengurusan,
    currentDivision,
    loginWithCredentials,
    registerMemberAccount,
    logout,
    webSettings,
    menuConfig,
  } = useHimakalaStore();
  const navigate = useNavigate();
  const location = useLocation();
  const isHome = location.pathname === "/";
  const isAdminPage = /^\/admin(?:\/|$)/.test(location.pathname);
  const mainRef = useRef<HTMLElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const navigationRef = useRef<HTMLElement>(null);
  const adminMenuButtonRef = useRef<HTMLButtonElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const routePath = location.pathname + location.search;
  const publicNavItems = applyMenuConfig(
    PUBLIC_NAV_ITEMS,
    menuConfig,
    (item) => item.key,
  ).filter((item) => currentUser || item.to !== "/transparansi");
  const previousRoute = useRef(routePath);
  const [menuOpen, setMenuOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [authTab, setAuthTab] = useState<"login" | "register" | "forgot" | "verify">("login");
  const [verifyEmail, setVerifyEmail] = useState("");

  // State Login
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // State Lupa Password
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotKataUnik, setForgotKataUnik] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [forgotNotice, setForgotNotice] = useState("");
  const [isSendingReset, setIsSendingReset] = useState(false);

  // State Registrasi Anggota Biasa (NRP, No WA, Email Kampus, Password 2x)
  const [regNama, setRegNama] = useState("");
  const [regNrp, setRegNrp] = useState("");
  const [regWa, setRegWa] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPass1, setRegPass1] = useState("");
  const [regPass2, setRegPass2] = useState("");
  const [regKataUnik, setRegKataUnik] = useState("");
  const [regError, setRegError] = useState("");
  const { saving: isRegistering, save: saveRegistration } = useConfirmedSubmission();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [location.pathname]);

  useEffect(() => {
    if (previousRoute.current === routePath) return;
    previousRoute.current = routePath;
    setMenuOpen(false);
    setAdminMenuOpen(false);
    setAccountOpen(false);
    mainRef.current?.focus({ preventScroll: true });
  }, [routePath]);

  useEffect(() => {
    if (!accountOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (!accountRef.current?.contains(event.target as Node)) setAccountOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [accountOpen]);

  function togglePublicMenu() {
    if (menuOpen) {
      setMenuOpen(false);
      menuButtonRef.current?.focus();
      return;
    }
    setMenuOpen(true);
  }

  useEffect(() => {
    if (menuOpen && window.matchMedia("(max-width: 1023px)").matches) {
      navigationRef.current?.querySelector("a")?.focus();
    }
  }, [menuOpen]);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (isAdminPage || isHome || preference.matches) return;
    const animation = mainRef.current?.animate(
      [{ opacity: 0.3, translate: "0 12px" }, { opacity: 1, translate: "0 0" }],
      { duration: 370, easing: "cubic-bezier(.2,.7,.25,1)" },
    );
    const stopMotion = () => { if (preference.matches) animation?.cancel(); };
    preference.addEventListener("change", stopMotion);
    return () => {
      preference.removeEventListener("change", stopMotion);
      animation?.cancel();
    };
  }, [location.pathname, isAdminPage, isHome]);

  function openAuth(tab: "login" | "register") {
    setAuthTab(isRegistering ? "register" : tab);
    setLoginError("");
    setForgotError("");
    setForgotNotice("");
    setForgotKataUnik("");
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }

  function closeAuth() {
    dialogRef.current?.close();
  }

  // Hitung pengajuan proker yang menunggu izin Ketua Divisi
  const pendingCount = prokers.filter((p) => {
    if (p.status_izin !== "menunggu_izin_kabid") return false;
    if (currentUser?.peran === "ketua_himakala") return true;
    if (currentUser?.peran === "ketua_divisi" && currentDivision) {
      return p.id_divisi === currentDivision.id;
    }
    return false;
  }).length;

  // Menu Kepengurusan berdasarkan Enum `peran_pengguna` & Divisi dari Database
  function getDivisionMenus(): NavItem[] {
    return applyMenuConfig(baseDivisionMenus(), menuConfig, (item) => adminMenuKey(item.to));
  }

  function baseDivisionMenus(): NavItem[] {
    if (!currentUser || currentUser.peran === "anggota") return [];

    const role = currentUser.peran;
    if (role === "admin_web") {
      return [
        { to: "/admin?tab=pengaturan-web", label: "Pengaturan Web", icon: Settings },
        { to: "/admin?tab=status-server", label: "Status Server", icon: Activity },
        { to: "/admin?tab=kelola-menu", label: "Kelola Menu", icon: ListChecks },
        { to: "/admin?tab=angkat-ketua", label: "Angkat Ketua HIMAKALA", icon: Users },
        { to: "/admin?tab=log-web", label: "Log Aktivitas", icon: History },
      ];
    }
    const divSlug = currentUser.divisi_slug || "bph";
    const divName = currentDivision?.nama || "BPH";

    // 1. Ketua HIMAKALA (Divisi BPH - Ketua BPH): Akses penuh seluruh divisi & fungsi
    if (role === "ketua_himakala") {
      return [
        { to: "/admin?tab=proker", label: "Proker 6 Divisi", icon: FolderKanban },
        {
          to: "/admin?tab=izin",
          label: "Izin Proker",
          icon: CheckSquare,
          badge: pendingCount,
        },
        { to: "/admin?tab=keuangan", label: "Kas & Anggaran", icon: Wallet },
        { to: "/admin?tab=dokumen", label: "Dokumen & SK", icon: FileText },
        { to: "/admin?tab=pengguna", label: "Anggota Aktif", icon: ShieldCheck },
        { to: "/admin?tab=pengurus", label: "Angkat Pengurus", icon: Users },
        { to: "/admin?tab=berita", label: "Berita Medinfo", icon: Newspaper },
        {
          to: "/admin?tab=aspirasi",
          label: "Aspirasi Anggota",
          icon: MessageSquarePlus,
        },
      ];
    }

    // 2. Sekretaris (Divisi BPH): Bebas CRUD Proker + Dokumen + Tambah Anggota & Angkat Pengurus
    if (role === "sekretaris") {
      return [
        { to: "/admin?tab=proker", label: "CRUD Proker", icon: FolderKanban },
        { to: "/admin?tab=dokumen", label: "Dokumen & SK", icon: FileText },
        { to: "/admin?tab=pengguna", label: "Anggota Aktif", icon: ShieldCheck },
        { to: "/admin?tab=pengurus", label: "Angkat Pengurus", icon: Users },
      ];
    }

    // 3. Bendahara (Divisi BPH): Bebas CRUD Proker + Kas & Anggaran
    if (role === "bendahara") {
      return [
        { to: "/admin?tab=proker", label: "CRUD Proker", icon: FolderKanban },
        { to: "/admin?tab=keuangan", label: "Kas & Anggaran", icon: Wallet },
      ];
    }

    // 4. Ketua Divisi / Pengurus Divisi (Luar Negeri, Dalam Negeri, Media dan Informasi, PSDM, RSTEK, BPH)
    const items: NavItem[] = [
      {
        to: "/admin?tab=proker",
        label:
          role === "ketua_divisi"
            ? `CRUD Proker ${divName}`
            : `Proker ${divName} (Izin)`,
        icon: FolderKanban,
      },
    ];

    if (role === "ketua_divisi") {
      items.push({
        to: "/admin?tab=izin",
        label: `Izin ${divName}`,
        icon: CheckSquare,
        badge: pendingCount,
      });
      items.push({ to: "/admin?tab=pengurus", label: "Angkat Staf", icon: Users });
    }

    // Fungsi spesifik tiap divisi (Penambahan anggota & pengurus hanya oleh Ketua & Sekretaris):
    if (divSlug === "medinfo") {
      items.push({
        to: "/admin?tab=berita",
        label: "Publikasi Medinfo",
        icon: Newspaper,
      });
    } else if (divSlug === "dalam-negeri") {
      items.push({
        to: "/admin?tab=aspirasi",
        label: "Aspirasi Internal",
        icon: MessageSquarePlus,
      });
    }

    return items;
  }

  const divisionMenus = getDivisionMenus();
  const activeAdminMenu = divisionMenus.find(({ to }) => to === routePath ||
    (routePath === "/admin" && to === `/admin?tab=${currentUser?.peran === "admin_web" ? "pengaturan-web" : "proker"}`));
  const ActiveAdminIcon = activeAdminMenu?.icon ?? Menu;

  function closeAdminMenu() {
    setAdminMenuOpen(false);
    adminMenuButtonRef.current?.focus();
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");
    setIsLoggingIn(true);
    try {
      const res = await loginWithCredentials(loginEmail, loginPassword);
      if (!res.ok) {
        setLoginError(res.error || "Login gagal.");
        return;
      }
      closeAuth();
      setLoginEmail("");
      setLoginPassword("");
      if (res.user?.peran === "admin_web") {
        navigate("/admin?tab=pengaturan-web");
      } else if (res.user && res.user.peran !== "anggota") {
        navigate("/admin?tab=proker");
      } else {
        navigate("/");
      }
    } finally {
      setIsLoggingIn(false);
    }
  }

  function openForgotPassword() {
    setForgotIdentifier(loginEmail.trim());
    setForgotKataUnik("");
    setForgotError("");
    setForgotNotice("");
    setLoginError("");
    setAuthTab("forgot");
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSendingReset) return;
    setForgotError("");
    setForgotNotice("");
    setIsSendingReset(true);
    try {
      const res = await requestPasswordReset(forgotIdentifier, forgotKataUnik);
      if (!res.ok) {
        setForgotError(res.error || "Permintaan reset password gagal.");
        return;
      }
      setForgotNotice(
        "Data akun dan kata unik keamanan cocok. Tautan reset password sudah dikirim ke email akun. Periksa inbox atau folder spam.",
      );
    } finally {
      setIsSendingReset(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isRegistering) return;
    setRegError("");
    const result = await saveRegistration({
      nama: regNama,
      nrp: regNrp,
      no_wa: regWa,
      email: regEmail,
      password: regPass1,
      confirmPassword: regPass2,
      kata_unik: regKataUnik,
      autoLogin: true,
    }, registerMemberAccount);

    if (!result) return;
    if (!result.ok) {
      setRegError(result.error);
      return;
    }

    setVerifyEmail(regEmail.trim().toLowerCase());
    setRegNama("");
    setRegNrp("");
    setRegWa("");
    setRegEmail("");
    setRegPass1("");
    setRegPass2("");
    setRegKataUnik("");
    setRegError("");
    setAuthTab("verify");
  }

  return (
    <div className="portal-shell">
      <a href="#main-content" className="portal-skip" onClick={() => mainRef.current?.focus({ preventScroll: true })}>
        Lewati ke konten utama
      </a>

      <header
        className="portal-header"
        onKeyDown={(event) => {
          if (event.key === "Escape" && menuOpen) {
            setMenuOpen(false);
            menuButtonRef.current?.focus();
          }
        }}
      >
        <div className="portal-container portal-header-row">
          <Link to="/" onClick={() => setMenuOpen(false)} className={cn("portal-brand", webSettings.nama_portal !== "HIMAKALA" && "min-w-0 shrink")}>
            <img src={himakalaLogo} alt="" width="48" height="48" className="shrink-0" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <strong>{webSettings.nama_portal}</strong>
              <small>PENS PSDKU Lamongan</small>
            </span>
          </Link>

          <nav
            ref={navigationRef}
            id="public-navigation"
            aria-label="Navigasi utama"
            className={cn("portal-navigation", menuOpen && "is-open")}
          >
            {publicNavItems.map(({ to, label }) => (
              <NavLink key={to} to={to} end={to === "/"} onClick={() => setMenuOpen(false)}>
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="portal-actions">
            {(isKepengurusan || currentUser?.peran === "admin_web") && (
              <Link to="/admin" className="portal-button portal-button-primary">
                Panel <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            )}
            {currentUser ? (
              <div
                ref={accountRef}
                className="portal-account"
                onKeyDown={(event) => {
                  if (event.key === "Escape" && accountOpen) {
                    setAccountOpen(false);
                    accountButtonRef.current?.focus();
                  }
                }}
              >
                <button
                  type="button"
                  ref={accountButtonRef}
                  aria-label={`Menu akun ${currentUser.nama}`}
                  aria-expanded={accountOpen}
                  aria-controls="portal-account-menu"
                  className="portal-icon-button"
                  onClick={() => setAccountOpen((open) => !open)}
                >
                  <InitialAvatar
                    name={currentUser.nama}
                    src={currentUser.foto_url}
                    className="h-8 w-8 text-[0.7rem]"
                  />
                </button>
                {accountOpen && (
                  <div id="portal-account-menu" className="portal-account-menu">
                    <div className="portal-account-summary">
                      <strong>{currentUser.nama}</strong>
                      <span>{getRoleLabel(currentUser.peran)}</span>
                    </div>
                    <Link
                      to="/profil"
                      className="portal-account-item"
                      onClick={() => setAccountOpen(false)}
                    >
                      <UserRound size={16} aria-hidden="true" />
                      Profil saya
                    </Link>
                    <button
                      type="button"
                      className="portal-account-item"
                      onClick={() => {
                        setAccountOpen(false);
                        logout();
                        if (isAdminPage || location.pathname.startsWith("/profil")) navigate("/");
                      }}
                    >
                      <LogOut size={16} aria-hidden="true" />
                      Keluar
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button type="button" className="portal-button portal-button-outline" onClick={() => openAuth("login")}>
                Masuk <ArrowUpRight size={17} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              ref={menuButtonRef}
              aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
              aria-expanded={menuOpen}
              aria-controls="public-navigation"
              className="portal-icon-button portal-menu-toggle"
              onClick={togglePublicMenu}
            >
              {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      {isAdminPage && divisionMenus.length > 0 && (
        <nav
          aria-label="Menu kepengurusan"
          className="portal-admin-nav"
          data-collapsible={divisionMenus.length > 1}
          data-expanded={adminMenuOpen}
          onKeyDown={(event) => {
            if (event.key === "Escape" && adminMenuOpen && adminMenuButtonRef.current?.getClientRects().length) {
              closeAdminMenu();
            }
          }}
        >
          {divisionMenus.length > 1 && (
            <div className="portal-container portal-admin-menu-summary">
              <button
                type="button"
                ref={adminMenuButtonRef}
                className="portal-admin-menu-link portal-admin-menu-toggle"
                aria-expanded={adminMenuOpen}
                aria-controls="admin-navigation-links"
                aria-label={activeAdminMenu ? `Menu kepengurusan: ${activeAdminMenu.label}` : undefined}
                onClick={() => setAdminMenuOpen(!adminMenuOpen)}
              >
                <ActiveAdminIcon className="h-4 w-4" aria-hidden="true" />
                {activeAdminMenu?.label ?? "Menu kepengurusan"}
                {!!activeAdminMenu?.badge && <span className="portal-admin-menu-count" aria-hidden="true">{activeAdminMenu.badge}</span>}
                <ChevronDown className="portal-admin-menu-chevron h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
          <div id="admin-navigation-links" className="portal-container portal-admin-menu">
            {divisionMenus.map(({ to, label, icon: Icon, badge }) => (
              <Link
                key={to}
                to={to}
                aria-current={to === activeAdminMenu?.to ? "page" : undefined}
                className="portal-admin-menu-link"
                onClick={() => {
                  if (to === routePath && adminMenuOpen && adminMenuButtonRef.current?.getClientRects().length) {
                    closeAdminMenu();
                  }
                }}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
                {!!badge && <span className="portal-admin-menu-count">{badge}</span>}
              </Link>
            ))}
          </div>
        </nav>
      )}

      <main
        ref={mainRef}
        id="main-content"
        tabIndex={-1}
        className={isHome ? undefined : cn("portal-container portal-inner", !isAdminPage && "portal-public-content")}
      >
        {!isAdminPage && webSettings.pengumuman && (
          <aside aria-label="Pengumuman web" className="portal-container py-3 text-sm font-semibold text-ink [overflow-wrap:anywhere]">
            {webSettings.pengumuman}
          </aside>
        )}
        {children(() => openAuth("register"), () => openAuth("login"))}
      </main>

      <footer className="portal-footer">
        <div className="portal-container portal-footer-content">
          <div>
            <Link to="/" className="portal-brand">
              <img src={himakalaLogo} alt="" width="48" height="48" />
              <span className="min-w-0 [overflow-wrap:anywhere]"><strong>{webSettings.nama_portal}</strong><small>PENS PSDKU Lamongan</small></span>
            </Link>
            <p className="mt-4 max-w-xs text-sm text-shellMuted">
              Himpunan Mahasiswa PSDKU Lamongan, Politeknik Elektronika Negeri Surabaya.
            </p>
          </div>
          <nav aria-label="Tautan footer">
            {publicNavItems.filter(({ to }) => to !== "/").map(({ to, label }) => (
              <Link key={to} to={to}>{label}</Link>
            ))}
          </nav>
          <img src={pensLogo} width="42" height="42" alt="Logo PENS" className="rounded-md bg-white p-1 object-contain" />
        </div>
        {import.meta.env.DEV && isAdminPage && (
          <div className="portal-container flex items-center gap-3 pb-5 text-sm">
            <label htmlFor="ui-state-select">Simulasi tampilan</label>
            <select
              id="ui-state-select"
              value={uiState}
              onChange={(event) => setUiState(event.target.value as UIStateSimulation)}
              className="rounded-md bg-white px-3 py-1 text-ink"
            >
              <option value="normal">Normal</option>
              <option value="loading">Memuat</option>
              <option value="empty">Kosong</option>
              <option value="error">Galat</option>
            </select>
          </div>
        )}
      </footer>

      <dialog
        ref={dialogRef}
        aria-labelledby="modal-login-title"
        className="portal-dialog rounded-2xl bg-[#fbfaf6] p-6 text-ink"
      >
        <div className="flex items-center justify-between">
          <h2
            id="modal-login-title"
            className="font-display text-lg font-bold text-[#0B1938]"
          >
            {authTab === "login"
              ? "Masuk Portal HIMAKALA"
              : authTab === "register"
                ? "Registrasi Anggota HIMAKALA"
                : authTab === "verify"
                  ? "Verifikasi Email Akun"
                  : "Lupa Password Portal HIMAKALA"}
          </h2>
          <button
            type="button"
            onClick={closeAuth}
            aria-label="Tutup"
            className="portal-icon-button shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tab Switcher: Login vs Registrasi Anggota */}
        {(authTab === "login" || authTab === "register") && (
          <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl bg-white p-1 ink-border">
            <button
              type="button"
              disabled={isRegistering}
              onClick={() => {
                setAuthTab("login");
                setLoginError("");
                setForgotError("");
                setForgotNotice("");
              }}
              className={cn(
                "min-h-[36px] rounded-xl text-xs font-bold transition-colors",
                authTab === "login"
                  ? "bg-[#0B1938] text-white"
                  : "text-[#0B1938] hover:bg-[#FAD956]"
              )}
            >
              Masuk
            </button>
            <button
              type="button"
              disabled={isRegistering}
              onClick={() => {
                setAuthTab("register");
                setRegError("");
              }}
              className={cn(
                "min-h-[36px] rounded-xl text-xs font-bold transition-colors",
                authTab === "register"
                  ? "bg-[#0B1938] text-white"
                  : "text-[#0B1938] hover:bg-[#FAD956]"
              )}
            >
              Registrasi Anggota
            </button>
          </div>
        )}

        {authTab === "verify" ? (
          <>
            <div className="mt-4 flex items-start gap-3 rounded-2xl bg-[#CCF2EA] p-3.5 ink-border">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white ink-border">
                <MailCheck className="h-4 w-4 text-[#0B1938]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#0B1938]">
                  Registrasi berhasil. Silakan verifikasi akun dulu.
                </p>
                <p className="mt-1 text-xs text-[#3B4E73] [overflow-wrap:anywhere]">
                  Tautan verifikasi dikirim ke{" "}
                  <strong className="text-[#0B1938]">
                    {verifyEmail || "email kampusmu"}
                  </strong>
                  . Buka email tersebut dan klik tautan verifikasi sebelum masuk.
                </p>
              </div>
            </div>

            <p className="mt-3 text-xs text-[#3B4E73]">
              Belum menerima emailnya? Periksa folder spam atau promosi, lalu
              coba masuk lagi. Kalau tetap tidak ada, hubungi Ketua atau
              Sekretaris HIMAKALA.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <a
                href="https://mail.student.pens.ac.id/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#FAD956] px-4 py-2 text-xs font-bold text-[#0B1938] ink-border hover:bg-[#F2CC44]"
              >
                Buka Email Kampus
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setAuthTab("login");
                  setLoginEmail(verifyEmail);
                  setLoginPassword("");
                  setLoginError("");
                }}
                className="min-h-[40px] rounded-xl bg-[#026E9C] px-5 py-2 text-xs font-bold text-white ink-border hover:bg-[#01587E]"
              >
                Sudah verifikasi, masuk
              </button>
            </div>
          </>
        ) : authTab === "forgot" ? (
          <>
            <p className="mt-2.5 text-xs text-[#3B4E73]">
              Masukkan email kampus atau NRP yang terdaftar beserta kata unik
              keamanan yang kamu buat saat registrasi. Kami akan mengirim tautan
              untuk membuat password baru ke email akunmu.
            </p>

            <form
              onSubmit={handleForgotSubmit}
              aria-busy={isSendingReset}
              aria-describedby={forgotError ? "portal-forgot-error" : undefined}
              className="mt-4 space-y-3.5"
            >
              <div>
                <label
                  htmlFor="modal-forgot-identifier"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Email Kampus / NRP
                </label>
                <input
                  id="modal-forgot-identifier"
                  type="text"
                  required
                  value={forgotIdentifier}
                  onChange={(e) => {
                    setForgotIdentifier(e.target.value);
                    setForgotError("");
                    setForgotNotice("");
                  }}
                  autoComplete="username"
                  placeholder="Email kampus atau NRP"
                  className="mt-1 w-full min-h-[42px] rounded-xl bg-white px-3.5 py-2 text-xs text-[#0B1938] ink-border"
                />
              </div>

              <div>
                <label
                  htmlFor="modal-forgot-kata-unik"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Kata Unik Keamanan
                </label>
                <input
                  id="modal-forgot-kata-unik"
                  type="text"
                  required
                  minLength={6}
                  maxLength={64}
                  value={forgotKataUnik}
                  onChange={(e) => {
                    setForgotKataUnik(e.target.value);
                    setForgotError("");
                    setForgotNotice("");
                  }}
                  autoComplete="off"
                  placeholder="Kata unik yang kamu buat saat registrasi"
                  className="mt-1 w-full min-h-[42px] rounded-xl bg-white px-3.5 py-2 text-xs text-[#0B1938] ink-border"
                />
                <p className="mt-1 text-[11px] text-[#3B4E73]">
                  Wajib diisi agar hanya pemilik akun yang dapat meminta reset
                  password. Tidak peka huruf besar/kecil.
                </p>
              </div>

              {forgotError && (
                <p
                  id="portal-forgot-error"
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

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab("login");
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
                  className="min-h-[40px] rounded-xl bg-[#026E9C] px-5 py-2 text-xs font-bold text-white ink-border hover:bg-[#01587E] disabled:opacity-60"
                >
                  {isSendingReset
                    ? "Mengirim..."
                    : forgotNotice
                      ? "Kirim ulang tautan"
                      : "Kirim tautan reset"}
                </button>
              </div>
            </form>
          </>
        ) : authTab === "login" ? (
          <>
            <p className="mt-2.5 text-xs text-[#3B4E73]">
              Masuk menggunakan email kampus atau NRP.
            </p>

            <form onSubmit={handleLoginSubmit} aria-describedby={loginError ? "portal-login-error" : undefined} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Email Kampus / NRP
                </label>
                <input
                  id="login-email"
                  type="text"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  autoComplete="username"
                    placeholder="Email kampus atau NRP"
                  className="mt-1 w-full min-h-[42px] rounded-xl bg-white px-3.5 py-2 text-xs text-[#0B1938] ink-border"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-bold text-[#0B1938]"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="mt-1 w-full min-h-[42px] rounded-xl bg-white px-3.5 py-2 text-xs text-[#0B1938] ink-border"
                />
              </div>

              {loginError && (
                <p
                  id="portal-login-error" role="alert"
                  className="rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]"
                >
                  {loginError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={openForgotPassword}
                  className="min-h-[40px] rounded-xl bg-[#FAD956] px-4 py-2 text-xs font-bold text-[#0B1938] ink-border hover:bg-[#F2CC44]"
                >
                  Lupa password?
                </button>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeAuth}
                    className="min-h-[40px] rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#0B1938] ink-border"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isLoggingIn}
                    className="min-h-[40px] rounded-xl bg-[#026E9C] px-5 py-2 text-xs font-bold text-white ink-border hover:bg-[#01587E] disabled:opacity-60"
                  >
                    {isLoggingIn ? "Memeriksa..." : "Masuk"}
                  </button>
                </div>
              </div>
            </form>
          </>
        ) : (
          <>
            <p className="mt-2.5 text-xs text-[#3B4E73]">
              Registrasi mandiri untuk menjadi{" "}
              <strong className="text-[#0B1938]">
                Anggota Aktif HIMAKALA
              </strong>
              . Untuk pengangkatan Pengurus HIMAKALA hanya dapat dilakukan
              oleh Ketua dan Sekretaris dari daftar Anggota Aktif.
            </p>

            <form
              onSubmit={handleRegisterSubmit}
              aria-busy={isRegistering}
              aria-describedby={regError ? "portal-register-error" : undefined}
              className="mt-3.5"
            >
              <fieldset disabled={isRegistering} className="min-w-0 space-y-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="modal-reg-nrp"
                      className="block text-xs font-bold text-[#0B1938]"
                    >
                      NRP Mahasiswa
                    </label>
                    <input
                      id="modal-reg-nrp"
                      type="text"
                      required
                      value={regNrp}
                      onChange={(e) => setRegNrp(e.target.value)}
                      placeholder="3125500001"
                      className="mt-1 w-full min-h-[40px] rounded-xl bg-white px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="modal-reg-wa"
                      className="block text-xs font-bold text-[#0B1938]"
                    >
                      No. WhatsApp
                    </label>
                    <input
                      id="modal-reg-wa"
                      type="tel"
                      required
                      value={regWa}
                      onChange={(e) => setRegWa(e.target.value)}
                      placeholder="081234567890"
                      className="mt-1 w-full min-h-[40px] rounded-xl bg-white px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-reg-email"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Email Kampus PENS
                  </label>
                  <input
                    id="modal-reg-email"
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="mozakiibrahim@it.student.pens.ac.id"
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-white px-3.5 py-1.5 text-xs text-[#0B1938] ink-border"
                  />
                </div>

                <div>
                  <label
                    htmlFor="modal-reg-nama"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Nama Lengkap (Opsional)
                  </label>
                  <input
                    id="modal-reg-nama"
                    type="text"
                    value={regNama}
                    onChange={(e) => setRegNama(e.target.value)}
                    placeholder="Mozaki Ibrahim"
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-white px-3.5 py-1.5 text-xs text-[#0B1938] ink-border"
                  />
                </div>

                <div>
                  <label
                    htmlFor="modal-reg-kata-unik"
                    className="block text-xs font-bold text-[#0B1938]"
                  >
                    Kata Unik Keamanan
                  </label>
                  <input
                    id="modal-reg-kata-unik"
                    type="text"
                    required
                    minLength={6}
                    maxLength={64}
                    value={regKataUnik}
                    onChange={(e) => setRegKataUnik(e.target.value)}
                    autoComplete="off"
                    placeholder="Contoh: kucingoren2019"
                    className="mt-1 w-full min-h-[40px] rounded-xl bg-white px-3.5 py-1.5 text-xs text-[#0B1938] ink-border"
                  />
                  <p className="mt-1 text-[11px] text-[#3B4E73]">
                    Wajib diingat. Dipakai untuk verifikasi saat lupa password.
                    Minimal 6 karakter, tidak boleh sama dengan password, dan
                    tidak peka huruf besar/kecil.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="modal-reg-pass1"
                      className="block text-xs font-bold text-[#0B1938]"
                    >
                      Password
                    </label>
                    <input
                      id="modal-reg-pass1"
                      type="password"
                      required
                      value={regPass1}
                      onChange={(e) => setRegPass1(e.target.value)}
                      placeholder="Min. 6 karakter"
                      className="mt-1 w-full min-h-[40px] rounded-xl bg-white px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="modal-reg-pass2"
                      className="block text-xs font-bold text-[#0B1938]"
                    >
                      Ulangi Password
                    </label>
                    <input
                      id="modal-reg-pass2"
                      type="password"
                      required
                      value={regPass2}
                      onChange={(e) => setRegPass2(e.target.value)}
                      placeholder="Ketik ulang password"
                      className="mt-1 w-full min-h-[40px] rounded-xl bg-white px-3 py-1.5 text-xs text-[#0B1938] ink-border"
                    />
                  </div>
                </div>

                {regError && (
                  <p
                    id="portal-register-error" role="alert"
                    className="rounded-xl bg-[#FEE2E2] p-2.5 text-xs font-bold text-[#0B1938]"
                  >
                    {regError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={closeAuth}
                    className="min-h-[40px] rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#0B1938] ink-border"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isRegistering}
                    className="min-h-[40px] rounded-xl bg-[#026E9C] px-5 py-2 text-xs font-bold text-white ink-border hover:bg-[#01587E] disabled:opacity-60"
                  >
                    {isRegistering ? "Mendaftarkan..." : "Daftar Anggota"}
                  </button>
                </div>
              </fieldset>
            </form>
          </>
        )}
      </dialog>
    </div>
  );
}
