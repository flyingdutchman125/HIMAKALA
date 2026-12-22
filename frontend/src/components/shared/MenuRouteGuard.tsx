import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { LockKeyhole } from "lucide-react";
import { PixelBar } from "@/components/shared/PixelPanels";
import { useHimakalaStore } from "@/services/himakala-store";

/**
 * Memblokir route yang menunya dinonaktifkan lewat Kelola Menu,
 * bukan sekadar menyembunyikan tautannya.
 */
export function MenuRouteGuard({
  menuKey,
  children,
}: {
  menuKey: string;
  children: ReactNode;
}) {
  const { isMenuActive } = useHimakalaStore();
  if (isMenuActive(menuKey)) return <>{children}</>;

  return (
    <div className="pixel-page">
      <section
        aria-labelledby="heading-menu-nonaktif"
        className="pixel-panel mx-auto w-full max-w-xl"
        data-tone="amber"
      >
        <PixelBar icon={LockKeyhole}>
          <h1 id="heading-menu-nonaktif" className="pixel-panel-title">
            Halaman dinonaktifkan
          </h1>
        </PixelBar>
        <div className="pixel-content text-center">
          <LockKeyhole className="mx-auto h-7 w-7 text-[#0B1938]" aria-hidden="true" />
          <p className="mt-3 text-sm text-muted">
            Halaman ini sedang dinonaktifkan oleh pengelola web. Silakan kembali
            ke beranda atau hubungi pengurus HIMAKALA.
          </p>
          <Link to="/" className="pixel-action mt-4 inline-flex">
            Kembali ke beranda
          </Link>
        </div>
      </section>
    </div>
  );
}
