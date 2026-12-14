import React, { useEffect, useRef, useState } from "react";
import "./HeroRailBackground.css";

const poster = "/assets/silk-road-night-poster.v1.webp";
const mobilePoster = "/assets/silk-road-night-mobile.v1.webp";
const film = "/assets/silk-road-night-hero.v1.mp4";
const desktops = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";
const reducedMotion = "(prefers-reduced-motion: reduce)";

export default function HeroRailBackground({ locale }) {
  const [allowMedia, setAllowMedia] = useState(false);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [inView, setInView] = useState(true);
  const layer = useRef(null);
  const video = useRef(null);
  const zh = locale === "zh";

  useEffect(() => {
    const desktop = window.matchMedia(desktops);
    const motion = window.matchMedia(reducedMotion);
    const connection = navigator.connection;
    let cancel = () => {};
    function choose() {
      cancel();
      const slow = connection?.saveData || /^(slow-2g|2g|3g)$/.test(connection?.effectiveType || "");
      if (!desktop.matches || motion.matches || slow) {
        setAllowMedia(false);
        setLoaded(false);
        setRunning(false);
        return;
      }
      // Start only after the first page load and browser idle. Poster is independent.
      function defer() {
        if ("requestIdleCallback" in window) {
          const id = window.requestIdleCallback(() => setAllowMedia(true), { timeout: 2500 });
          cancel = () => window.cancelIdleCallback(id);
        } else {
          const id = window.setTimeout(() => setAllowMedia(true), 700);
          cancel = () => window.clearTimeout(id);
        }
      }
      if (document.readyState === "complete") defer();
      else {
        window.addEventListener("load", defer, { once: true });
        cancel = () => window.removeEventListener("load", defer);
      }
    }
    choose();
    desktop.addEventListener("change", choose);
    motion.addEventListener("change", choose);
    connection?.addEventListener?.("change", choose);
    return () => {
      cancel();
      desktop.removeEventListener("change", choose);
      motion.removeEventListener("change", choose);
      connection?.removeEventListener?.("change", choose);
    };
  }, []);

  useEffect(() => {
    if (!layer.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.07 });
    observer.observe(layer.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = video.current;
    if (!el || !allowMedia || failed) return;
    let active = true;
    const playWhenVisible = () => {
      if (!active) return;
      if (!inView || paused || document.hidden) {
        el.pause();
      } else {
        el.muted = true;
        el.play().catch(() => {
          if (active) setRunning(false);
        });
      }
    };
    playWhenVisible();
    document.addEventListener("visibilitychange", playWhenVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", playWhenVisible);
      el.pause();
    };
  }, [allowMedia, failed, inView, paused]);

  const onToggle = () => {
    if (running) setPaused(true);
    else {
      setPaused(false);
      const pending = video.current?.play();
      pending?.catch(() => setRunning(false));
    }
  };

  return (
    <>
      <div className="hero-rail-media" ref={layer} aria-hidden="true">
        <picture>
          <source media="(max-width: 767px)" srcSet={mobilePoster} />
          <img src={poster} alt="" fetchPriority="high" decoding="async" width="1280" height="640" />
        </picture>
        {allowMedia && !failed && (
          <video
            className={loaded ? "hero-rail-media__video is-ready" : "hero-rail-media__video"}
            ref={video}
            src={film}
            poster={poster}
            muted
            loop
            playsInline
            preload="none"
            disablePictureInPicture
            tabIndex={-1}
            onPlaying={() => { setLoaded(true); setRunning(true); }}
            onPause={() => setRunning(false)}
            onError={() => { setFailed(true); setRunning(false); }}
          />
        )}
      </div>
      <div className="hero-rail-scrim" aria-hidden="true" />
      {allowMedia && !failed && (
        <button className="hero-rail-toggle" type="button" onClick={onToggle}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
            {running ? <path d="M4 3h3v10H4zm5 0h3v10H9z" /> : <path d="M5 3v10l8-5z" />}
          </svg>
          <span>{running ? (zh ? "暂停背景" : "Pause background") : (zh ? "播放背景" : "Play background")}</span>
        </button>
      )}
    </>
  );
}
