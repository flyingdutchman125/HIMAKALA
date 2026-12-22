import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Camera, Newspaper, X } from "lucide-react";
import newsArt from "@/assets/kartu-berita.webp";
import { DataStateView } from "@/components/shared/DataStateView";
import { PixelBar, PixelIntro } from "@/components/shared/PixelPanels";
import { formatTanggal } from "@/lib/utils";
import { useHimakalaStore } from "@/services/himakala-store";
import type { Berita } from "@/types/entities";

const categories = ["all", "Transparansi", "Kegiatan", "Pengumuman"];

export function NewsGalleryPage() {
  const { newsList, gallery, prokers, dataView } = useHimakalaStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [activeArticle, setActiveArticle] = useState<Berita | null>(null);
  const dialogTrigger = useRef<HTMLButtonElement | null>(null);
  const articleDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = articleDialog.current;
    if (activeArticle && dialog && !dialog.open) dialog.showModal();
  }, [activeArticle]);

  const query = searchQuery.trim().toLowerCase();
  const hasFilters = selectedCategory !== "all" || Boolean(query);
  const filteredNews = newsList.filter((article) =>
    article.status_terbit &&
    (selectedCategory === "all" || article.kategori === selectedCategory) &&
    (!query || article.judul.toLowerCase().includes(query))
  );

  return (
    <div className="pixel-page pixel-page-news space-y-7">
      <PixelIntro
        title="Berita & galeri"
        description="Baca pengumuman terbaru dan telusuri dokumentasi kegiatan HIMAKALA."
        image={newsArt}
      />

      <div className="pixel-toolbar pixel-arrive">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div aria-label="Kategori berita" role="group" className="pixel-filters">
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                aria-pressed={selectedCategory === category}
                onClick={() => setSelectedCategory(category)}
                className="pixel-chip"
              >
                {category === "all" ? "Semua" : category}
              </button>
            ))}
          </div>
          <input
            aria-label="Cari berita"
            type="search"
            placeholder="Cari berita"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="portal-search pixel-search w-full sm:w-64"
          />
        </div>
      </div>

      <DataStateView
        {...dataView("berita")}
        isEmpty={filteredNews.length === 0}
        emptyTitle={hasFilters ? "Tidak ada berita yang cocok" : "Berita belum tersedia"}
        emptyDescription={hasFilters ? "Coba kata kunci atau kategori lain." : "Berita yang dipublikasikan akan muncul di sini."}
        emptyActionLabel={hasFilters ? "Hapus filter" : undefined}
        onResetState={hasFilters ? () => {
          setSelectedCategory("all");
          setSearchQuery("");
        } : undefined}
      >
        <div className="pixel-grid">
          {filteredNews.map((article) => (
            <article key={article.id} className="pixel-panel pixel-card">
              <PixelBar icon={Newspaper}>
                <span>{article.kategori}</span>
                <time dateTime={article.tanggal}>{formatTanggal(article.tanggal)}</time>
              </PixelBar>
              {article.foto_url && (
                <img
                  src={article.foto_url}
                  alt=""
                  loading="lazy"
                  className="aspect-[16/9] w-full border-b border-[#0B1938] object-cover"
                />
              )}
              <div className="pixel-card-body">
                <h2 className="pixel-panel-title">{article.judul}</h2>
                {article.ringkasan && <p className="line-clamp-3">{article.ringkasan}</p>}
                <div className="mt-auto flex w-full flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{article.penulis}</span>
                  <button type="button" onClick={(event) => {
                      dialogTrigger.current = event.currentTarget;
                      setActiveArticle(article);
                    }} className="pixel-action">
                    Baca <ArrowUpRight size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </DataStateView>

      <section aria-labelledby="galeri-kegiatan" className="pixel-panel pixel-arrive" data-tone="sky">
        <PixelBar icon={Camera}><h2 id="galeri-kegiatan" className="pixel-panel-title">Dokumentasi kegiatan</h2></PixelBar>
        <div className="pixel-content">
          <DataStateView
            {...dataView("galeri")}
            isEmpty={gallery.length === 0}
            emptyTitle="Belum ada dokumentasi"
            emptyDescription="Dokumentasi yang dipublikasikan akan muncul di sini."
            emptyContent={<p className="text-sm text-muted">Dokumentasi yang dipublikasikan akan muncul di sini.</p>}
          >
            <div className="pixel-grid">
              {gallery.map((item) => {
                const program = prokers.find((entry) => entry.id === item.id_proker);
                return (
                  <article key={item.id} className="pixel-panel pixel-card" data-tone={item.warna_kartu}>
                    <PixelBar icon={Camera}>
                      <span>{item.divisi_nama}</span>
                      <time dateTime={item.tanggal}>{formatTanggal(item.tanggal)}</time>
                    </PixelBar>
                    {item.foto_url && (
                      <img
                        src={item.foto_url}
                        alt=""
                        loading="lazy"
                        className="aspect-[16/9] w-full border-b border-[#0B1938] object-cover"
                      />
                    )}
                    <div className="pixel-card-body">
                      <h3 className="pixel-panel-title">{item.judul_kegiatan}</h3>
                      {item.keterangan && <p className="line-clamp-3">{item.keterangan}</p>}
                      {program && (
                        <div className="mt-auto flex w-full justify-end pt-2">
                          <Link to={`/proker/${program.slug}`} className="pixel-action">
                            Proker <ArrowUpRight size={16} aria-hidden="true" />
                          </Link>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </DataStateView>
        </div>
      </section>

      <dialog
        ref={articleDialog}
        onClose={() => {
          setActiveArticle(null);
          dialogTrigger.current?.focus({ preventScroll: true });
        }}
        aria-labelledby="modal-news-title"
        className="portal-dialog pixel-reading-dialog"
      >
        {activeArticle && (
          <>
            <PixelBar icon={Newspaper}>{activeArticle.kategori}</PixelBar>
            {activeArticle.foto_url && (
              <img
                src={activeArticle.foto_url}
                alt=""
                className="max-h-72 w-full object-cover"
              />
            )}
            <div className="pixel-content">
              <div className="flex items-start justify-between gap-4">
                <h2 id="modal-news-title" className="pixel-heading">{activeArticle.judul}</h2>
                <button
                  type="button"
                  aria-label="Tutup"
                  onClick={() => articleDialog.current?.close()}
                  className="portal-icon-button shrink-0"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <p className="mt-2 text-sm text-muted">
                {activeArticle.penulis} · {formatTanggal(activeArticle.tanggal)}
              </p>
              <p className="mt-4 whitespace-pre-wrap break-words leading-relaxed">{activeArticle.isi}</p>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
