import { lazy, Suspense, useEffect, type ReactNode } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { MenuRouteGuard } from "@/components/shared/MenuRouteGuard";
import { HomePage } from "@/pages/public/HomePage";
import { HimakalaStoreProvider } from "@/services/himakala-store";

const AdminPanelPage = lazy(() =>
  import("@/pages/admin/AdminPanelPage").then((module) => ({ default: module.AdminPanelPage }))
);
const AspirationPage = lazy(() =>
  import("@/pages/public/AspirationPage").then((module) => ({ default: module.AspirationPage }))
);
const NewsGalleryPage = lazy(() =>
  import("@/pages/public/NewsGalleryPage").then((module) => ({ default: module.NewsGalleryPage }))
);
const OrganizationPage = lazy(() =>
  import("@/pages/public/OrganizationPage").then((module) => ({ default: module.OrganizationPage }))
);
const ProkerPage = lazy(() =>
  import("@/pages/public/ProkerPage").then((module) => ({ default: module.ProkerPage }))
);
const ProfilePage = lazy(() =>
  import("@/pages/public/ProfilePage").then((module) => ({ default: module.ProfilePage }))
);
const ResetPasswordPage = lazy(() =>
  import("@/pages/public/ResetPasswordPage").then((module) => ({ default: module.ResetPasswordPage }))
);
const TransparencyPage = lazy(() =>
  import("@/pages/public/TransparencyPage").then((module) => ({ default: module.TransparencyPage }))
);

function RouteTitleUpdater() {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname;
    if (path === "/") {
      document.title = "Beranda | HIMAKALA PENS PSDKU Lamongan";
    } else if (path.startsWith("/proker")) {
      document.title = "Program Kerja & Kalender | HIMAKALA PENS";
    } else if (path.startsWith("/transparansi")) {
      document.title = "Transparansi Kas & Pusat Dokumen | HIMAKALA PENS";
    } else if (path.startsWith("/organisasi") || path.startsWith("/tentang")) {
      document.title = "6 Divisi Kepengurusan | HIMAKALA PENS";
    } else if (path.startsWith("/berita")) {
      document.title = "Berita, Pengumuman & Galeri | HIMAKALA PENS";
    } else if (path.startsWith("/aspirasi")) {
      document.title = "Kirim & Lacak Aspirasi Mahasiswa | HIMAKALA PENS";
    } else if (path.startsWith("/profil")) {
      document.title = "Profil Saya | HIMAKALA PENS";
    } else if (path.startsWith("/reset-password")) {
      document.title = "Atur Ulang Password | HIMAKALA PENS";
    } else if (path.startsWith("/admin")) {
      document.title = "Panel Admin Pengurus | HIMAKALA PENS";
    } else {
      document.title = "HIMAKALA PENS PSDKU Lamongan";
    }
  }, [location.pathname]);

  return null;
}

export default function App() {
  const guard = (menuKey: string, element: ReactNode) => (
    <MenuRouteGuard menuKey={menuKey}>{element}</MenuRouteGuard>
  );

  return (
    <HimakalaStoreProvider>
      <BrowserRouter>
        <RouteTitleUpdater />
        <AppShell>
          {(openRegistration, openLogin) => (
            <Suspense fallback={<p role="status" className="py-8 text-center text-sm font-medium text-muted">Memuat halaman…</p>}>
              <Routes>
                <Route path="/" element={<HomePage onRegister={openRegistration} />} />
                <Route path="/proker" element={guard("publik:proker", <ProkerPage />)} />
                <Route path="/proker/:slug" element={guard("publik:proker", <ProkerPage />)} />
                <Route path="/transparansi" element={guard("publik:transparansi", <TransparencyPage onLogin={openLogin} />)} />
                <Route path="/transparansi/keuangan" element={guard("publik:transparansi", <TransparencyPage onLogin={openLogin} />)} />
                <Route path="/transparansi/dokumen" element={guard("publik:transparansi", <TransparencyPage onLogin={openLogin} />)} />
                <Route path="/organisasi" element={guard("publik:organisasi", <OrganizationPage />)} />
                <Route path="/tentang" element={guard("publik:organisasi", <OrganizationPage />)} />
                <Route path="/tentang/struktur" element={guard("publik:organisasi", <OrganizationPage />)} />
                <Route path="/tentang/arsip" element={guard("publik:organisasi", <OrganizationPage />)} />
                <Route path="/berita" element={guard("publik:berita", <NewsGalleryPage />)} />
                <Route path="/galeri" element={guard("publik:berita", <NewsGalleryPage />)} />
                <Route path="/aspirasi" element={guard("publik:aspirasi", <AspirationPage />)} />
                <Route path="/aspirasi/kirim" element={guard("publik:aspirasi", <AspirationPage />)} />
                <Route path="/aspirasi/lacak" element={guard("publik:aspirasi", <AspirationPage />)} />
                <Route path="/profil" element={<ProfilePage onLogin={openLogin} />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/kontak" element={guard("publik:organisasi", <OrganizationPage />)} />
                <Route path="/admin" element={<AdminPanelPage />} />
                <Route path="/admin/*" element={<AdminPanelPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          )}
        </AppShell>
      </BrowserRouter>
    </HimakalaStoreProvider>
  );
}

