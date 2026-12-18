import { useEffect, useRef, useState } from "react";

export function useHomeJourney(showJoin: boolean) {
  const homeRef = useRef<HTMLDivElement>(null);
  const [currentChapter, setCurrentChapter] = useState("kampus");
  const [motionPaused, setMotionPaused] = useState(false);

  useEffect(() => {
    const home = homeRef.current;
    if (!home) return;

    const chapters = Array.from(home.querySelectorAll<HTMLElement>("[data-journey-section]"));
    const hero = chapters[0];
    let frame = 0;

    function update() {
      frame = 0;
      if (!home || !hero) return;
      const bounds = home.getBoundingClientRect();
      const viewHeight = window.innerHeight;
      const headerHeight = bounds.top + window.scrollY;
      const distance = Math.max(1, bounds.height + headerHeight - viewHeight);
      const progress = Math.min(1, window.scrollY / distance);
      const drift = Math.min(86, Math.max(0, -hero.getBoundingClientRect().top * 0.19));
      home.style.setProperty("--journey-progress", String(progress));
      home.style.setProperty("--scene-drift", `${drift}px`);

      let active = hero.id;
      for (const chapter of chapters) {
        if (chapter.getBoundingClientRect().top > viewHeight * 0.4) break;
        active = chapter.id;
      }
      setCurrentChapter(active);
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    const size = new ResizeObserver(schedule);
    size.observe(home);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      size.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [showJoin]);

  return { homeRef, currentChapter, motionPaused, setMotionPaused };
}
