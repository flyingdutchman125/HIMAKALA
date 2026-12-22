import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { InitialAvatar } from "@/components/shared/DataStateView";
import { getRoleLabel } from "@/lib/utils";
import type { Pengguna } from "@/types/entities";

interface IdCardControls {
  turn: (delta: number) => void;
  reset: () => void;
}

export function IdCardPreview({ user }: { user: Pengguna }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<IdCardControls | null>(null);
  const dragRef = useRef<{ id: number; x: number } | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let closed = false;
    let frame = 0;
    let started = false;
    let visible = false;
    let releaseScene: (() => void) | undefined;

    async function mountScene() {
      try {
        const { createIdCardScene, ID_CARD_START_ANGLE } = await import("./id-card-scene");
        if (closed || !host) return;

        const scene = createIdCardScene(host, {
          nama: user.nama,
          nrp: user.nrp,
          prodi: user.prodi,
          peran: getRoleLabel(user.peran),
          fotoUrl: user.foto_url,
        });

        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let yaw = ID_CARD_START_ANGLE;
        let target = ID_CARD_START_ANGLE;
        let elapsed = 0;
        let previousFrame = 0;
        let holdUntil = 0;

        function draw() {
          scene.draw(yaw, reducedMotion ? 0 : elapsed);
        }

        function tick(now: number) {
          if (previousFrame) elapsed += Math.min((now - previousFrame) / 1000, 0.05);
          previousFrame = now;
          if (elapsed > holdUntil) {
            target = ID_CARD_START_ANGLE + Math.sin(elapsed * 0.45) * 0.3;
          }
          yaw += (target - yaw) * 0.1;
          draw();
          frame = requestAnimationFrame(tick);
        }

        function schedule() {
          cancelAnimationFrame(frame);
          previousFrame = 0;
          if (visible && !reducedMotion) frame = requestAnimationFrame(tick);
        }

        controlsRef.current = {
          turn(delta) {
            target += delta;
            yaw += delta * 0.55;
            holdUntil = elapsed + 8;
            draw();
          },
          reset() {
            yaw = ID_CARD_START_ANGLE;
            target = ID_CARD_START_ANGLE;
            elapsed = 0;
            holdUntil = 0;
            draw();
          },
        };

        function recoverFallback(event: Event) {
          event.preventDefault();
          releaseScene?.();
          setStatus("unavailable");
        }
        scene.canvas.addEventListener("webglcontextlost", recoverFallback);
        releaseScene = () => {
          releaseScene = undefined;
          cancelAnimationFrame(frame);
          controlsRef.current = null;
          scene.canvas.removeEventListener("webglcontextlost", recoverFallback);
          scene.destroy();
        };

        scene.resize();
        draw();
        schedule();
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
      } else if (visible) {
        controlsRef.current?.reset();
      }
    });
    intersection.observe(host);

    function handleVisibility() {
      if (document.hidden) controlsRef.current?.reset();
    }
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      closed = true;
      intersection.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      releaseScene?.();
    };
  }, [user.nama, user.nrp, user.prodi, user.peran, user.foto_url]);

  function turn(delta: number) {
    controlsRef.current?.turn(delta);
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    dragRef.current = { id: event.pointerId, x: event.clientX };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const active = dragRef.current;
    if (active?.id !== event.pointerId) return;
    const delta = event.clientX - active.x;
    if (delta === 0) return;
    controlsRef.current?.turn(delta * 0.012);
    active.x = event.clientX;
  }

  function stopDrag(event: PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.id === event.pointerId) dragRef.current = null;
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      turn(-0.35);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      turn(0.35);
    } else if (event.key === "Home") {
      event.preventDefault();
      controlsRef.current?.reset();
    }
  }

  const modelReady = status === "ready";

  return (
    <figure className="m-0">
      <div
        className="relative h-[210px] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing sm:h-[300px] lg:h-[340px]"
        onPointerDown={startDrag}
        onPointerMove={drag}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
        onLostPointerCapture={stopDrag}
        onKeyDown={handleKey}
        tabIndex={modelReady ? 0 : -1}
        role="group"
        aria-label={`Kartu ID 3D ${user.nama}${user.nrp ? `, NRP ${user.nrp}` : ""}${user.prodi ? `, ${user.prodi}` : ""}. Geser atau tekan tombol panah untuk memutar.`}
      >
        <div ref={hostRef} aria-hidden="true" className="h-full w-full" />
        {!modelReady && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <InitialAvatar
              name={user.nama}
              src={user.foto_url}
              className="h-28 w-28 rounded-none font-display text-3xl shadow-[6px_6px_0_#8d5d24]"
            />
          </div>
        )}
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#3B4E73]">
        <span>
          {status === "loading" && "Menyiapkan kartu ID 3D…"}
          {status === "unavailable" && "Tampilan 3D tidak tersedia di perangkat ini."}
          {status === "ready" && "Geser kartu untuk memutar"}
        </span>
        {status === "ready" && (
          <button
            type="button"
            onClick={() => controlsRef.current?.reset()}
            className="min-h-[30px] rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#0B1938] ink-border hover:bg-[#FAD956]"
          >
            Posisi awal
          </button>
        )}
      </figcaption>
    </figure>
  );
}
