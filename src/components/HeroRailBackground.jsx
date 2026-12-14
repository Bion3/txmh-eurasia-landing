import React, { useEffect, useRef, useState } from "react";
import "./HeroRailBackground.css";

const poster = "/assets/silk-road-night-poster.v1.webp";
const mobilePoster = "/assets/silk-road-night-mobile.v1.webp";
const film = "/assets/silk-road-night-hero.v1.mp4";

export default function HeroRailBackground({ locale }) {
  const layer = useRef(null);
  const video = useRef(null);
  const toggle = useRef(null);
  const [desktop, setDesktop] = useState(false);
  const [running, setRunning] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const zh = locale === "zh";

  useEffect(() => {
    const el = video.current;
    const wide = window.matchMedia("(min-width: 960px)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = navigator.connection;
    // Touch-capable Windows laptops are desktops, even with a coarse pointer.
    const handheld = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const eligible = () => wide.matches && !handheld;
    let alive = true;
    let ready = false;
    let inView = true;
    let intent = "auto";
    let token = 0;
    const pause = () => { token++; el.pause(); };

    function start(manual = false) {
      if (!alive || !eligible()) return;
      if (!manual && (!inView || document.hidden || intent === "pause" ||
        (intent === "auto" && (!ready || motion.matches || connection?.saveData)))) {
        pause();
        return;
      }
      if (!el.paused && !el.error) return;
      el.defaultMuted = true;
      el.muted = true;
      if (!el.hasAttribute("src") || (manual && el.error)) {
        setFailed(false);
        el.src = film;
        el.load();
      }
      if (el.error) return;
      const current = ++token;
      el.play().catch(() => { if (alive && current === token) setRunning(false); });
    }

    function sync() {
      const enabled = eligible();
      setDesktop(enabled);
      if (enabled) start();
      else {
        pause();
        setRunning(false);
        setLoaded(false);
        if (el.hasAttribute("src")) {
          el.removeAttribute("src");
          el.load();
        }
      }
    }

    // First paint gets the poster; this deadline avoids a never-ending wait
    // for unrelated resources or for an idle callback.
    const readyNow = () => { ready = true; sync(); };
    const deadline = window.setTimeout(readyNow, document.readyState === "complete" ? 350 : 1250);
    const onLoad = () => { window.clearTimeout(deadline); readyNow(); };
    window.addEventListener("load", onLoad, { once: true });

    const observer = "IntersectionObserver" in window && new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView) sync(); else pause();
    }, { threshold: 0.07 });
    observer?.observe?.(layer.current);
    const onVisibility = () => { if (document.hidden) pause(); else sync(); };
    toggle.current = () => {
      if (!el.paused && !el.error) { intent = "pause"; pause(); }
      else { intent = "play"; start(true); }
    };

    wide.addEventListener("change", sync);
    motion.addEventListener("change", sync);
    connection?.addEventListener?.("change", sync);
    document.addEventListener("visibilitychange", onVisibility);
    sync();
    return () => {
      alive = false;
      toggle.current = null;
      window.clearTimeout(deadline);
      window.removeEventListener("load", onLoad);
      document.removeEventListener("visibilitychange", onVisibility);
      wide.removeEventListener("change", sync);
      motion.removeEventListener("change", sync);
      connection?.removeEventListener?.("change", sync);
      observer?.disconnect?.();
      pause();
    };
  }, []);

  return (
    <>
      <div className="hero-rail-media" ref={layer} aria-hidden="true">
        <picture>
          <source media="(max-width: 767px)" srcSet={mobilePoster} />
          <img src={poster} alt="" fetchPriority="high" decoding="async" width="1280" height="640" />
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
          onPlaying={() => { setLoaded(true); setRunning(true); setFailed(false); }}
          onPause={() => setRunning(false)}
          onError={() => { setFailed(true); setRunning(false); setLoaded(false); }}
        />
      </div>
      <div className="hero-rail-scrim" aria-hidden="true" />
      {desktop && (
        <button className="hero-rail-toggle" type="button" onClick={() => toggle.current?.()}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
            {running ? <path d="M4 3h3v10H4zm5 0h3v10H9z" /> : <path d="M5 3v10l8-5z" />}
          </svg>
          <span>{running ? (zh ? "暂停背景" : "Pause background") : failed ? (zh ? "重试播放背景" : "Retry background") : (zh ? "播放背景" : "Play background")}</span>
        </button>
      )}
    </>
  );
}
