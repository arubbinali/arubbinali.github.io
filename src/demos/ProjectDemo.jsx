import React, { Component, Suspense, lazy, useEffect, useRef, useState } from "react";
import { FiDownload, FiPlay, FiX } from "react-icons/fi";
import Film from "./Film";
import FILMS from "./films";
import { whenStill } from "../components/still";
import { DOWNLOADS } from "../data/repos.mjs";
import { glideTo } from "../smoothScroll";
import "./demos.css";

const DEMOS = {
  inheritance: { load: lazy(() => import("./InheritanceDemo")), label: "Run it in your browser", hint: "Downloads Python the first time, so give it a few seconds." },
  mathlab: { load: lazy(() => import("./MathLabDemo")), label: "Try it in your browser", hint: "Opens instantly, works on phones too.", asTaken: true },
  mysql: { load: lazy(() => import("./SqlDemo")), label: "Try it in your browser", hint: "With the database from the film, and two more." },
  dank: { load: lazy(() => import("./DankApp")), label: "Try it in your browser", hint: "The real window, with a pretend bot behind it.", asTaken: true, picture: "/demos/dank.webp" },
};

const RELEASES = "https://api.github.com/repos/arubbinali/arubbinali.github.io/releases?per_page=20";
const KEPT = "doaor-downloads", HALF_A_DAY = 432e5;
let releaseRequest = null;
// The buttons only appear once the .exe files are actually published. GitHub answers sixty times
// an hour, so its answer is kept for half a day, and an old one is better than none.
async function askForReleases() {
  let kept = null;
  try { kept = JSON.parse(window.localStorage.getItem(KEPT)); } catch { /* closed, or something else in there */ }
  if (kept && Date.now() - kept.at < HALF_A_DAY) return kept.files;
  try {
    const answer = await fetch(RELEASES);
    if (!answer.ok) return kept?.files || [];
    const assets = (await answer.json()).find((release) => release.tag_name === "desktop-apps")?.assets || [];
    const files = assets.map(({ name, size, browser_download_url: url }) => ({ name, size, url }));
    try { window.localStorage.setItem(KEPT, JSON.stringify({ at: Date.now(), files })); } catch { /* then it asks again next time */ }
    return files;
  } catch { return kept?.files || []; }
}
const releaseAssets = () => (releaseRequest ??= askForReleases());

export function DesktopDownload({ file }) {
  const [asset, setAsset] = useState(null);
  useEffect(() => { if (!DOWNLOADS) return undefined; let live = true; releaseAssets().then((assets) => { if (live) setAsset(assets.find((item) => item.name === file) || null); }); return () => { live = false; }; }, [file]);
  if (!asset) return null;
  return <a className="pill" href={asset.url}><FiDownload aria-hidden="true" />Download for Windows ({Math.round(asset.size / 1048576)} MB)</a>;
}

class DemoBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p className="demo-error" role="alert">This demo hit a problem. Close it and open it again.</p> : this.props.children; }
}

export function DemoClip({ name, label }) {
  const ref = useRef(null);
  useEffect(() => {
    const video = ref.current;
    if (!video || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    let off = () => {};
    const observer = new IntersectionObserver(([entry]) => { off(); if (entry.isIntersecting) off = whenStill(() => video.play().catch(() => {})); else video.pause(); }, { threshold: .25 });
    observer.observe(video);
    return () => { off(); observer.disconnect(); };
  }, []);
  return <video ref={ref} className="demo-clip as-taken" muted loop playsInline preload="none" poster={`/demos/${name}.jpg`} aria-label={label}><source src={`/demos/${name}.mp4`} type="video/mp4" /></video>;
}

// The preview of a project, and the project itself in its place as soon as someone wants to try it.
export default function ProjectDemo({ id, clip }) {
  const [open, setOpen] = useState(false), stage = useRef(null);
  const { load: Demo, label, hint, asTaken, picture } = DEMOS[id];
  // What opens is not always as high as what was there, so the page goes to where it begins if that is out of sight.
  const turn = (to) => {
    setOpen(to);
    window.requestAnimationFrame(() => {
      const box = stage.current; if (!box) return;
      box.querySelector("button")?.focus({ preventScroll: true });
      const top = box.getBoundingClientRect().top; if (top < 120 || top > window.innerHeight * 0.6) glideTo(top + window.scrollY - 130, 0.9);
    });
  };
  return <div className="stage" ref={stage} data-open={open || undefined}>
    {open ? <>
      <div className="stage-bar"><span>Running in your browser</span><button type="button" onClick={() => turn(false)}><FiX aria-hidden="true" />Close</button></div>
      <div className={asTaken ? "as-taken" : "in-colour"}><DemoBoundary><Suspense fallback={<p className="stage-wait" role="status">Opening…</p>}><Demo /></Suspense></DemoBoundary></div>
    </> : <>
      {FILMS[id] ? <Film name={id} label={clip} /> : picture ? <img className="demo-clip as-taken" src={picture} alt={clip} width="1600" height="900" loading="lazy" /> : <DemoClip name={id} label={clip} />}
      <div className="stage-start"><button type="button" className="pill" onClick={() => turn(true)}><FiPlay aria-hidden="true" />{label}</button><span>{hint}</span></div>
    </>}
  </div>;
}
