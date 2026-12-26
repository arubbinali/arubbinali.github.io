import React, { useCallback, useEffect, useRef, useState } from "react";
import { FiMaximize2, FiMinimize2, FiPause, FiPlay } from "react-icons/fi";
import { whenStill } from "../components/still";
import { afterIntro } from "../intro/playing";
import FILMS from "./films";

// The sharpest file that this screen can show and this device plays without effort. The last one plays everywhere, and is enough for a phone.
async function choose(files) {
  const last = files[files.length - 1], { width, height } = window.screen;
  if (Math.min(width, height) < 600 || Math.max(width, height) * (window.devicePixelRatio || 1) <= last.width || !navigator.mediaCapabilities?.decodingInfo) return last;
  for (const file of files.slice(0, -1)) {
    try {
      const { src, type: contentType, ...size } = file, can = await navigator.mediaCapabilities.decodingInfo({ type: "file", video: { contentType, ...size, framerate: 60 } });
      if (can.supported && can.smooth && can.powerEfficient) return file;
    } catch { /* then the next one */ }
  }
  return last;
}

// Who asked for less motion or less data starts the film by hand, and only then does it load.
const waits = () => typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches || Boolean(navigator.connection?.saveData);

// A film about a project. It plays while it is on the screen, and a click on one of its parts goes there.
export default function Film({ name, label }) {
  const { long, parts, poster, files, small } = FILMS[name], frame = useRef(null), video = useRef(null), bars = useRef([]), byHand = useRef(false);
  const [auto] = useState(() => !waits()), [file, setFile] = useState(null), [playing, setPlaying] = useState(false), [part, setPart] = useState(0), [full, setFull] = useState(false);
  const partAt = (time) => parts.reduce((last, [from], index) => (time >= from - 0.02 ? index : last), 0);

  const show = useCallback(() => {
    const now = video.current?.currentTime || 0;
    bars.current.forEach((bar, index) => { const from = parts[index][0], to = parts[index + 1]?.[0] ?? long; bar?.style.setProperty("--done", Math.min(1, Math.max(0, (now - from) / (to - from))).toFixed(4)); });
    setPart(partAt(now));
  }, [parts, long]); // eslint-disable-line react-hooks/exhaustive-deps

  // It loads when it comes near, plays while enough of it is on the screen, and stays paused once someone has paused it.
  // The first time it waits until the page around it is done and its first seconds are there: they are the largest. If too little is there
  // after three seconds, the line is too slow for this file, and the small one takes its place. Some phones only load once it plays.
  useEffect(() => {
    const box = frame.current; if (!box || !("IntersectionObserver" in window)) { choose(files).then(setFile); return undefined; }
    let live = true;
    const near = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { near.disconnect(); choose(files).then((one) => { if (live) setFile(one); }); } }, { rootMargin: "60% 0px" });
    near.observe(box); return () => { live = false; near.disconnect(); };
  }, [files]);
  useEffect(() => {
    if (!file || !("IntersectionObserver" in window)) return undefined;
    const film = video.current; let seen = false, ready = false, timer = 0, waited = 0, wait = () => {};
    const start = () => { wait(); wait = whenStill(() => { if (seen && ready && auto && !byHand.current) film.play().catch(() => {}); }); };
    const look = () => {
      waited += 1; const there = film.buffered.length ? film.buffered.end(0) : 0;
      if (waited === 12 && there && there < 5 && film.paused && file !== small) { setFile(small); return; }
      ready = waited > 5 && (there > 9 || waited > 40 || (waited > 8 && film.networkState !== film.NETWORK_LOADING)); if (ready) { window.clearInterval(timer); start(); }
    };
    const inView = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (!seen) film.pause(); else if (ready) start(); else timer ||= window.setInterval(look, 250); }, { threshold: 0.35 });
    const off = afterIntro(() => inView.observe(film)); return () => { off(); wait(); inView.disconnect(); window.clearInterval(timer); };
  }, [file, auto, small]);
  useEffect(() => {
    if (!playing) return undefined;
    let next = 0; const step = () => { show(); next = window.requestAnimationFrame(step); }; step();
    return () => window.cancelAnimationFrame(next);
  }, [playing, show]);

  // The whole screen. The pointer and the buttons go after a moment without a movement.
  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === frame.current && Boolean(frame.current));
    document.addEventListener("fullscreenchange", change); return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  useEffect(() => {
    const box = frame.current; if (!full || !box) return undefined;
    let timer = 0; const awake = () => { box.dataset.awake = ""; window.clearTimeout(timer); timer = window.setTimeout(() => delete box.dataset.awake, 2200); }; awake();
    box.addEventListener("pointermove", awake); box.addEventListener("keydown", awake); return () => { window.clearTimeout(timer); delete box.dataset.awake; box.removeEventListener("pointermove", awake); box.removeEventListener("keydown", awake); };
  }, [full]);
  const enlarge = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (frame.current.requestFullscreen) frame.current.requestFullscreen().catch(() => {});
    else video.current.webkitEnterFullscreen?.();
  };

  const play = () => { byHand.current = false; video.current.play().catch(() => {}); };
  const turn = () => { if (video.current.paused) play(); else { byHand.current = true; video.current.pause(); } };
  const go = (index) => { video.current.currentTime = parts[index][0] + 0.001; show(); play(); };
  const keys = (event) => {
    if (event.target.closest("button") && event.key === " ") return;
    if (event.key === " ") turn(); else if (event.key === "ArrowRight") go((part + 1) % parts.length); else if (event.key === "ArrowLeft") go(Math.max(0, part - (video.current.currentTime - parts[part][0] < 1.5 ? 1 : 0))); else return;
    event.preventDefault();
  };

  // After a click with the mouse the space key belongs to the film, and not to the button that was clicked.
  const take = (event) => { if (event.detail) frame.current.focus({ preventScroll: true }); };

  return <div className="film" ref={frame} tabIndex={-1} onClick={take} onKeyDown={keys} role="group" aria-label={label}>
    <video ref={video} className="demo-clip as-taken" key={file?.src} src={file?.src} poster={poster} muted loop playsInline preload={file && auto ? "auto" : "none"} aria-hidden="true" tabIndex={-1} onClick={turn} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onSeeked={show} />
    <div className="film-bar">
      <button type="button" onClick={turn} aria-label={playing ? "Pause the film" : "Play the film"}>{playing ? <FiPause aria-hidden="true" /> : <FiPlay aria-hidden="true" />}</button>
      <ol>{parts.map(([from, title], index) => <li key={title} ref={(bar) => { bars.current[index] = bar; }} style={{ flexGrow: (parts[index + 1]?.[0] ?? long) - from }}>
        <button type="button" onClick={() => go(index)} aria-current={index === part ? "step" : undefined}><i aria-hidden="true" /><span>{title}</span></button>
      </li>)}</ol>
      <button type="button" onClick={enlarge} aria-label={full ? "Leave full screen" : "Full screen"}>{full ? <FiMinimize2 aria-hidden="true" /> : <FiMaximize2 aria-hidden="true" />}</button>
    </div>
  </div>;
}
