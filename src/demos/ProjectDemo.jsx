import React, { Component, Suspense, lazy, useEffect, useRef, useState } from "react";
import { FiDownload, FiPlay, FiX } from "react-icons/fi";
import "./demos.css";

const DEMOS = {
  inheritance: { load: lazy(() => import("./InheritanceDemo")), label: "Run it in your browser", hint: "Downloads Python the first time, so give it a few seconds." },
  mathlab: { load: lazy(() => import("./MathLabDemo")), label: "Try it in your browser", hint: "Opens instantly, works on phones too." },
  mysql: { load: lazy(() => import("./SqlDemo")), label: "Try it in your browser", hint: "Comes with two sample databases to query." },
};

const RELEASES = "https://api.github.com/repos/arubbinali/arubbinali.github.io/releases?per_page=20";
let releaseRequest = null;
// The buttons only appear once the .exe files are actually published.
function releaseAssets() {
  releaseRequest ??= fetch(RELEASES).then((response) => (response.ok ? response.json() : [])).then((releases) => releases.find((release) => release.tag_name === "desktop-apps")?.assets || []).catch(() => []);
  return releaseRequest;
}

export function DesktopDownload({ file }) {
  const [asset, setAsset] = useState(null);
  useEffect(() => { let live = true; releaseAssets().then((assets) => { if (live) setAsset(assets.find((item) => item.name === file) || null); }); return () => { live = false; }; }, [file]);
  if (!asset) return null;
  return <a className="demo-download" href={asset.browser_download_url}><FiDownload aria-hidden="true" /> Download for Windows ({Math.round(asset.size / 1048576)} MB)</a>;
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
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) video.play().catch(() => {}); else video.pause(); }, { threshold: .25 });
    observer.observe(video);
    return () => observer.disconnect();
  }, []);
  return <video ref={ref} className="demo-clip" muted loop playsInline preload="none" poster={`/demos/${name}.jpg`} aria-label={label}><source src={`/demos/${name}.mp4`} type="video/mp4" /></video>;
}

export default function ProjectDemo({ id, file }) {
  const [open, setOpen] = useState(false);
  const { load: Demo, label, hint } = DEMOS[id];
  return <div className="project-demo">
    <div className="project-demo-actions">
      <button type="button" className="demo-launch" aria-expanded={open} onClick={() => setOpen((now) => !now)}>{open ? <><FiX aria-hidden="true" /> Close demo</> : <><FiPlay aria-hidden="true" /> {label}</>}</button>
      {file && <DesktopDownload file={file} />}
      {!open && <span>{hint}</span>}
    </div>
    {open && <DemoBoundary><Suspense fallback={<p className="demo-empty" role="status">Opening…</p>}><Demo /></Suspense></DemoBoundary>}
  </div>;
}
