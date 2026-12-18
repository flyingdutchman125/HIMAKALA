import { lazy, Suspense, useEffect } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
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
    } else if (path.startsWith("/admin")) {
      document.title = "Panel Admin Pengurus | HIMAKALA PENS";
    } else {
      document.title = "HIMAKALA PENS PSDKU Lamongan";
    }
  }, [location.pathname]);

  return null;
}

export default function App() {
  return (
    <HimakalaStoreProvider>
      <BrowserRouter>
        <RouteTitleUpdater />
        <AppShell>
          {(openRegistration) => (
            <Suspense fallback={<p role="status" className="py-8 text-center text-sm font-medium text-muted">Memuat halaman…</p>}>
              <Routes>
                <Route path="/" element={<HomePage onRegister={openRegistration} />} />
                <Route path="/proker" element={<ProkerPage />} />
                <Route path="/proker/:slug" element={<ProkerPage />} />
                <Route path="/transparansi" element={<TransparencyPage />} />
                <Route path="/transparansi/keuangan" element={<TransparencyPage />} />
                <Route path="/transparansi/dokumen" element={<TransparencyPage />} />
                <Route path="/organisasi" element={<OrganizationPage />} />
                <Route path="/tentang" element={<OrganizationPage />} />
                <Route path="/tentang/struktur" element={<OrganizationPage />} />
                <Route path="/tentang/arsip" element={<OrganizationPage />} />
                <Route path="/berita" element={<NewsGalleryPage />} />
                <Route path="/galeri" element={<NewsGalleryPage />} />
                <Route path="/aspirasi" element={<AspirationPage />} />
                <Route path="/aspirasi/kirim" element={<AspirationPage />} />
                <Route path="/aspirasi/lacak" element={<AspirationPage />} />
                <Route path="/kontak" element={<OrganizationPage />} />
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

