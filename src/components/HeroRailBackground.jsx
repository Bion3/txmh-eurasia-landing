import React, { useEffect, useRef, useState } from "react";
import "./HeroRailBackground.css";

const poster = "/assets/silk-road-night-poster.v2.webp";
const mobilePoster = "/assets/silk-road-night-mobile.v2.webp";
const film = "/assets/silk-road-night-hero.v2.mp4";

export default function HeroRailBackground({ staticBackground = false }) {
  const layer = useRef(null);
  const video = useRef(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const el = video.current;
    if (staticBackground) {
      el.pause();
      setLoaded(false);
      if (el.hasAttribute("src")) { el.removeAttribute("src"); el.load(); }
      return;
    }

    const wide = window.matchMedia("(min-width: 960px)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = navigator.connection;
    const handheld = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    let ready = false;
    let inView = true;
    let active = true;
    let idle = null;

    function sync() {
      if (!active) return;
      if (!wide.matches || handheld || motion.matches || connection?.saveData) {
        el.pause();
        setLoaded(false);
        if (el.hasAttribute("src")) { el.removeAttribute("src"); el.load(); }
        return;
      }
      if (!ready || !inView || document.hidden) { el.pause(); return; }
      if (!el.paused) return;
      el.defaultMuted = true;
      el.muted = true;
      if (!el.hasAttribute("src")) el.src = film;
      if (!el.error) el.play().catch(() => {});
    }

    function readyNow() { ready = true; sync(); }
    const deadline = window.setTimeout(readyNow, 1800);
    function afterPaint() {
      if ("requestIdleCallback" in window) idle = window.requestIdleCallback(readyNow, { timeout: 950 });
      else idle = window.setTimeout(readyNow, 350);
    }
    if (document.readyState === "complete") afterPaint();
    else window.addEventListener("load", afterPaint, { once: true });

    const observer = "IntersectionObserver" in window && new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }, { threshold: 0.07 });
    observer?.observe?.(layer.current);
    wide.addEventListener("change", sync);
    motion.addEventListener("change", sync);
    connection?.addEventListener?.("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();

    return () => {
      active = false;
      window.clearTimeout(deadline);
      if (idle !== null) {
        if ("cancelIdleCallback" in window) window.cancelIdleCallback(idle);
        else window.clearTimeout(idle);
      }
      window.removeEventListener("load", afterPaint);
      document.removeEventListener("visibilitychange", sync);
      wide.removeEventListener("change", sync);
      motion.removeEventListener("change", sync);
      connection?.removeEventListener?.("change", sync);
      observer?.disconnect?.();
      el.pause();
    };
  }, [staticBackground]);

  return (
    <>
      <div className="hero-rail-media" ref={layer} aria-hidden="true">
        <picture>
          <source media="(max-width: 767px)" srcSet={mobilePoster} />
          <img src={poster} alt="" fetchPriority="high" decoding="async" width="1440" height="600" />
        </picture>
        <video
          className={loaded ? "hero-rail-media__video is-ready" : "hero-rail-media__video"}
          ref={video}
          muted
          playsInline
          loop
          preload="none"
          disablePictureInPicture
          tabIndex={-1}
          onPlaying={() => setLoaded(true)}
          onError={() => setLoaded(false)}
        />
      </div>
      <div className="hero-rail-scrim" aria-hidden="true" />
    </>
  );
}
