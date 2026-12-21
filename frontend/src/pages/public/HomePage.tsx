import { useEffect, useRef, type PointerEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  MessageSquare,
  Pause,
  Play,
  Users,
  Wallet,
} from "lucide-react";
import organizationArt from "@/assets/kartu-organisasi.webp";
import transparencyArt from "@/assets/kartu-transparansi.webp";
import aspirationArt from "@/assets/kartu-aspirasi.webp";
import { useHomeJourney } from "@/features/dashboard/useHomeJourney";
import { CampusPreview } from "@/features/dashboard/CampusPreview";
import { DataStateView } from "@/components/shared/DataStateView";
import { formatTanggal } from "@/lib/utils";
import { useHimakalaStore } from "@/services/himakala-store";

const portalLinks = [
  {
    to: "/organisasi",
    label: "Kenali organisasinya",
    description: "Temui enam divisi dan pengurus di balik kegiatan HIMAKALA.",
    category: "Organisasi",
    action: "Lihat divisi",
    image: organizationArt,
    icon: Users,
    color: "organization",
  },
  {
    to: "/transparansi",
    label: "Cek kas & dokumen",
    description: "Buka laporan anggaran dan telusuri dokumen resmi himpunan.",
    category: "Transparansi",
    action: "Buka laporan",
    image: transparencyArt,
    icon: Wallet,
    color: "transparency",
  },
  {
    to: "/aspirasi",
    label: "Sampaikan aspirasi",
    description: "Sampaikan usulanmu dan pantau tindak lanjutnya dengan kode pelacakan.",
    category: "Aspirasi",
    action: "Kirim atau lacak",
    image: aspirationArt,
    icon: MessageSquare,
    color: "aspiration",
  },
];

const chapters = [
  { id: "kampus", label: "Kampus" },
  { id: "jelajahi", label: "Jelajahi" },
  { id: "agenda", label: "Agenda" },
  { id: "bergabung", label: "Bergabung" },
];

function tiltCard(event: PointerEvent<HTMLAnchorElement>) {
  if (event.pointerType !== "mouse") return;
  const { currentTarget, clientX, clientY } = event;
  const rect = currentTarget.getBoundingClientRect();
  currentTarget.style.setProperty("--card-rx", `${(0.5 - (clientY - rect.top) / rect.height) * 6}deg`);
  currentTarget.style.setProperty("--card-ry", `${((clientX - rect.left) / rect.width - 0.5) * 7}deg`);
}

function resetCard(event: PointerEvent<HTMLAnchorElement>) {
  event.currentTarget.style.removeProperty("--card-rx");
  event.currentTarget.style.removeProperty("--card-ry");
}

export function HomePage({ onRegister }: { onRegister: () => void }) {
  const { activePeriod, currentUser, divisions, publishedProkers, dataView, isKepengurusan } =
    useHimakalaStore();
  const navigate = useNavigate();
  const { homeRef, currentChapter, motionPaused, setMotionPaused } = useHomeJourney(!currentUser);
  const ambientRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const home = homeRef.current;
    const ambient = ambientRef.current;
    if (!home || !ambient || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (target === ambient) {
          ambient.dataset.inView = String(isIntersecting);
        } else if (isIntersecting) {
          target.classList.add("home-revealed");
          observer.unobserve(target);
        }
      }
    });

    observer.observe(ambient);
    const nearViewport = window.innerHeight + 40;
    for (const section of home.querySelectorAll("[data-home-reveal]")) {
      if (section.getBoundingClientRect().top >= nearViewport) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [homeRef]);

  function resetParallax() {
    ambientRef.current?.style.removeProperty("--pointer-x");
    ambientRef.current?.style.removeProperty("--pointer-y");
  }

  function moveParallax(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse" || motionPaused) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    ambientRef.current?.style.setProperty("--pointer-x", `${x * 38}px`);
    ambientRef.current?.style.setProperty("--pointer-y", `${y * 30}px`);
  }

  const publishedPrograms = publishedProkers
    .filter((program) => program.id_periode === activePeriod.id && program.status_izin === "disetujui")
    .sort((first, second) => first.tanggal_mulai.localeCompare(second.tanggal_mulai));
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
  const upcomingPrograms = publishedPrograms
    .filter((program) => program.tanggal_selesai >= today && program.status !== "batal" && program.status !== "selesai")
    .slice(0, 4);

  return (
    <div ref={homeRef} className="home-experience" data-motion-paused={motionPaused}>
      <section
        id="kampus"
        className="home-hero"
        data-journey-section
        aria-labelledby="home-title"
        onPointerMove={moveParallax}
        onPointerLeave={resetParallax}
      >
        <div ref={ambientRef} className="home-ambient" data-paused={motionPaused} aria-hidden="true">
          <div className="home-ambient-depth">
            <div className="home-ambient-grid" />
            <div className="home-ambient-glow home-ambient-glow-blue" />
            <div className="home-ambient-glow home-ambient-glow-gold" />
            <div className="home-ambient-tiles home-ambient-tiles-east" />
            <div className="home-ambient-tiles home-ambient-tiles-west" />
            <div className="home-ambient-tiles home-ambient-tiles-north" />
          </div>
        </div>
        <div className="portal-container home-hero-grid">
          <div className="home-hero-copy">
            <p className="portal-kicker"><span aria-hidden="true" /> PENS PSDKU LAMONGAN</p>
            <h1 id="home-title">
              <span>Ruang berkarya</span>
              <span>mahasiswa</span>
              <span>Lamongan.</span>
            </h1>
            <p className="home-hero-description">
              Bersama HIMAKALA, mahasiswa Teknik Informatika dan Multimedia Broadcasting
              terhubung lewat kegiatan, kolaborasi, dan aspirasi.
            </p>
            <div className="home-hero-actions">
              <Link to="/proker" className="portal-button portal-button-primary">
                Jelajahi program <ArrowUpRight size={19} aria-hidden="true" />
              </Link>
              {!currentUser && (
                <button type="button" onClick={onRegister} className="portal-button portal-button-outline">
                  Gabung HIMAKALA <ArrowRight size={18} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
          <div className="home-scene"><CampusPreview motionPaused={motionPaused} /></div>
        </div>
        <div className="portal-container home-hero-foot">
          <a href="#jelajahi"><ArrowDown size={17} aria-hidden="true" /> Jelajahi portal</a>
          <span>Periode {activePeriod.nama}</span>
        </div>
        <div className="home-pixel-intro" aria-hidden="true"><i /><i /><i /></div>
      </section>

      <div className="home-journey">
        <div className="portal-container home-journey-row">
          <nav aria-label="Bagian beranda">
            {chapters.filter(({ id }) => id !== "bergabung" || !currentUser).map(({ id, label }) => (
              <a key={id} href={`#${id}`} aria-current={currentChapter === id ? "location" : undefined}>
                <span aria-hidden="true" />
                {label}
              </a>
            ))}
          </nav>
          <button
            type="button"
            className="home-ambient-toggle"
            aria-label={motionPaused ? "Lanjutkan efek halaman" : "Jeda efek halaman"}
            onClick={() => {
              resetParallax();
              setMotionPaused((paused) => !paused);
            }}
          >
            {motionPaused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
            <span>{motionPaused ? "Lanjutkan efek" : "Jeda efek"}</span>
          </button>
        </div>
        <div className="home-journey-progress" aria-hidden="true"><span /></div>
      </div>

      <section id="jelajahi" className="portal-container home-section home-explore" data-journey-section aria-labelledby="explore-title">
        <div className="home-section-heading" data-home-reveal>
          <h2 id="explore-title">Dekat dengan himpunan.</h2>
          <p>Dari mengenal pengurus hingga ikut menyuarakan ide.</p>
        </div>
        <div className="home-paths" data-home-reveal>
          {portalLinks.map(({ to, label, description, category, action, image, icon: Icon, color }) => (
            <Link
              key={to}
              to={to}
              className={`home-path home-path-${color}`}
              onPointerMove={motionPaused ? undefined : tiltCard}
              onPointerLeave={resetCard}
            >
              <div className="home-card-top">
                <span>{category}</span>
                <div><Icon size={20} strokeWidth={1.85} aria-hidden="true" /></div>
              </div>
              <div className="home-card-art">
                <img src={image} width="700" height="467" alt="" loading="lazy" decoding="async" />
              </div>
              <div className="home-card-copy">
                <h3>{label}</h3>
                <p>{description}</p>
                <span className="home-card-action">{action}<ArrowUpRight size={19} aria-hidden="true" /></span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section id="agenda" className="home-agenda" data-journey-section aria-labelledby="agenda-title">
        <div className="portal-container home-section home-agenda-grid" data-home-reveal>
          <div className="home-section-heading">
            <h2 id="agenda-title">Agenda kegiatan.</h2>
            <p>Lihat kegiatan yang akan datang dan temukan program yang ingin kamu ikuti.</p>
            <Link to="/proker" className="portal-button portal-button-outline mt-6">
              Semua program <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
          <DataStateView
            {...dataView("periode", "published_proker")}
            isEmpty={upcomingPrograms.length === 0}
            emptyTitle="Belum ada agenda mendatang"
            emptyDescription="Agenda akan muncul setelah program kerja dipublikasikan."
            emptyActionLabel={isKepengurusan ? "Kelola program kerja" : undefined}
            onEmptyAction={isKepengurusan ? () => navigate("/admin?tab=proker") : undefined}
          >
            <div className="home-agenda-list">
              {upcomingPrograms.map((program) => (
                <Link key={program.id} to={`/proker/${program.slug}`}>
                  <CalendarDays size={22} aria-hidden="true" />
                  <div>
                    <time dateTime={program.tanggal_mulai}>{formatTanggal(program.tanggal_mulai)}</time>
                    <h3>{program.judul}</h3>
                    <p>{divisions.find((division) => division.id === program.id_divisi)?.nama}</p>
                  </div>
                  <ArrowUpRight size={20} aria-hidden="true" />
                </Link>
              ))}
            </div>
          </DataStateView>
        </div>
      </section>

      {!currentUser && (
        <section id="bergabung" className="portal-container home-section" data-journey-section aria-labelledby="join-title">
          <div className="home-join" data-home-reveal>
            <div>
              <h2 id="join-title">Jadi bagian dari HIMAKALA.</h2>
              <p>Gunakan email kampus PENS untuk mendaftar sebagai anggota.</p>
            </div>
            <button type="button" onClick={onRegister} className="portal-button portal-button-primary">
              Daftar anggota <ArrowUpRight size={19} aria-hidden="true" />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
