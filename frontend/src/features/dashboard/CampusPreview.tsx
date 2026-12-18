import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ArrowLeft, ArrowRight, Box, Image, Pause, Play, RotateCcw } from "lucide-react";
import campusPoster from "@/assets/kampus-himakala.webp";

interface CampusControls {
  turn: (delta: number) => void;
  reset: () => void;
  animate: (playing: boolean) => void;
}

export function CampusPreview({ motionPaused }: { motionPaused: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<CampusControls | null>(null);
  const dragRef = useRef<{ id: number; x: number } | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [showModel, setShowModel] = useState(true);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const modelVisible = showModel && status === "ready";

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let closed = false;
    let visible = false;
    let frame = 0;
    let started = false;
    let releaseScene: (() => void) | undefined;
    let scheduleFrame: (() => void) | undefined;

    async function mountScene() {
      try {
        const { createCampusScene, CAMPUS_FRONT_ANGLE } = await import("./campus-scene");
        if (closed || !host) return;

        const scene = createCampusScene(host);
        let animating = false;
        let angle = CAMPUS_FRONT_ANGLE;
        let elapsed = 0;
        let motionAnchor = 0;
        let previousFrame = 0;

        const sway = () => Math.sin((elapsed - motionAnchor) * 0.53) * 0.46;
        const redraw = () => scene.draw(angle + (animating ? sway() : 0), elapsed);
        function tick(now: number) {
          if (previousFrame) elapsed += Math.min((now - previousFrame) / 1000, 0.05);
          previousFrame = now;
          redraw();
          frame = requestAnimationFrame(tick);
        }

        scheduleFrame = () => {
          cancelAnimationFrame(frame);
          previousFrame = 0;
          if (visible && animating) frame = requestAnimationFrame(tick);
        };

        function animate(next: boolean) {
          if (next === animating) return;
          if (animating) angle += sway();
          motionAnchor = elapsed;
          animating = next;
          redraw();
          scheduleFrame?.();
        }

        controlsRef.current = {
          animate,
          turn(delta) {
            animate(false);
            angle += delta;
            redraw();
          },
          reset() {
            animate(false);
            angle = CAMPUS_FRONT_ANGLE;
            elapsed = 0;
            redraw();
          },
        };

        const resize = new ResizeObserver(() => {
          scene.resize();
          redraw();
        });
        function recoverPoster(event: Event) {
          event.preventDefault();
          releaseScene?.();
          setStatus("unavailable");
        }
        scene.canvas.addEventListener("webglcontextlost", recoverPoster);
        releaseScene = () => {
          releaseScene = undefined;
          cancelAnimationFrame(frame);
          scheduleFrame = undefined;
          controlsRef.current = null;
          resize.disconnect();
          scene.canvas.removeEventListener("webglcontextlost", recoverPoster);
          scene.destroy();
        };
        scene.resize();
        redraw();
        resize.observe(host);
        setStatus("ready");
      } catch {
        releaseScene?.();
        setStatus("unavailable");
      }
    }

    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !started) {
        started = true;
        void mountScene();
      }
      scheduleFrame?.();
    });
    intersection.observe(host);

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    function handleMotionPreference(event: MediaQueryListEvent) {
      if (event.matches) setPlaying(false);
    }
    motionPreference.addEventListener("change", handleMotionPreference);

    return () => {
      closed = true;
      intersection.disconnect();
      motionPreference.removeEventListener("change", handleMotionPreference);
      releaseScene?.();
    };
  }, []);

  useEffect(() => {
    controlsRef.current?.animate(modelVisible && playing && !motionPaused);
  }, [modelVisible, motionPaused, playing]);

  function turn(delta: number) {
    setPlaying(false);
    controlsRef.current?.turn(delta);
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!modelVisible || !event.isPrimary || event.button !== 0) return;
    dragRef.current = { id: event.pointerId, x: event.clientX };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const active = dragRef.current;
    if (active?.id !== event.pointerId) return;
    const dx = event.clientX - active.x;
    if (dx === 0) return;
    turn(dx * 0.012);
    active.x = event.clientX;
  }

  function stopDrag(event: PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.id === event.pointerId) dragRef.current = null;
  }

  return (
    <figure className="home-hero-art">
      <div
        className="home-hero-image"
        data-model-visible={modelVisible}
        onPointerDown={startDrag}
        onPointerMove={drag}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
        onLostPointerCapture={stopDrag}
      >
        <img
          src={campusPoster}
          width="1250"
          height="834"
          alt={modelVisible ? "" : "Diorama kampus PENS Lamongan beratap merah dengan paviliun dan kolam di depan"}
          fetchPriority="high"
          draggable={false}
        />
        <div
          className="campus-model"
          ref={hostRef}
          role="img"
          aria-label="Model 3D kampus PENS Lamongan dengan gedung beratap merah, taman, dan kolam"
          aria-hidden={!modelVisible}
        />
        {modelVisible && <span className="campus-model-hint">Geser untuk memutar</span>}
      </div>
      <figcaption className="campus-caption">
        <div className="campus-caption-label">
          <strong>Kampus PENS Lamongan</strong>
          <span>
            {status === "loading" && "Menyiapkan tampilan 3D…"}
            {status === "unavailable" && "Tampilan 3D tidak tersedia"}
            {status === "ready" && (modelVisible ? "Diorama 3D" : "Ilustrasi kampus")}
          </span>
        </div>
        {status === "ready" && (
          <div className="campus-controls" role="group" aria-label="Kontrol tampilan kampus">
            {modelVisible && (
              <>
                <button type="button" aria-label="Putar ke kiri" title="Putar ke kiri" onClick={() => turn(-0.45)}>
                  <ArrowLeft size={17} aria-hidden="true" />
                </button>
                <button type="button" aria-label="Putar ke kanan" title="Putar ke kanan" onClick={() => turn(0.45)}>
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Kembali ke sudut awal"
                  title="Kembali ke sudut awal"
                  onClick={() => { setPlaying(false); controlsRef.current?.reset(); }}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={playing && !motionPaused ? "Jeda animasi 3D" : "Putar animasi 3D"}
                  title={motionPaused ? "Efek halaman sedang dijeda" : playing ? "Jeda animasi 3D" : "Putar animasi 3D"}
                  disabled={motionPaused}
                  onClick={() => setPlaying((value) => !value)}
                >
                  {playing && !motionPaused ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
                </button>
              </>
            )}
            <button
              type="button"
              className="campus-mode"
              onClick={() => setShowModel((value) => !value)}
            >
              {modelVisible ? <Image size={17} aria-hidden="true" /> : <Box size={17} aria-hidden="true" />}
              {modelVisible ? "Ilustrasi" : "Lihat 3D"}
            </button>
          </div>
        )}
      </figcaption>
    </figure>
  );
}
