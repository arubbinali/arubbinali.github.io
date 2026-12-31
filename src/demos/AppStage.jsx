import React, { useRef, useState } from "react";
import { FiDownload, FiMaximize2, FiPlay, FiRotateCw, FiX } from "react-icons/fi";
import { DOWNLOADS } from "../data/repos.mjs";
import { glideTo } from "../smoothScroll";
import useFit from "./useFit";

const WIDE = 1120; // as large as the window of an app, and never smaller than it can be
const narrow = () => window.matchMedia("(max-width: 860px)").matches;

// A picture of an app in the light the page is in. The page is its own negative in light mode, and
// the app is made to be one too, but for its one colour: so there are two pictures.
export function AppPicture({ dark, light, alt, ...rest }) {
  return <span className="app-picture">
    <img src={dark} alt={alt} width="1960" height="1103" loading="lazy" {...rest} />
    <img className="is-light" src={light} alt="" aria-hidden="true" width="1960" height="1103" loading="lazy" {...rest} />
  </span>;
}

// One of the apps of December 2026: a picture of it, and the app itself in its place as soon as
// somebody wants to try it. It is the same one as for Windows, with its Python in the browser. On a
// phone it opens on a page of its own, where there is more room.
export default function AppStage({ app, name, alt, picture }) {
  const [open, setOpen] = useState(false), [there, setThere] = useState(false), [lost, setLost] = useState(false);
  const stage = useRef(null), frame = useRef(null), start = useRef(null), tries = useRef(0), box = useFit(WIDE), address = `/demos/${app}/`;
  const look = () => { const top = stage.current.getBoundingClientRect().top; if (top < 100 || top > window.innerHeight * 0.4) glideTo(top + window.scrollY - 120, 0.9); };
  const begin = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0 || narrow()) return;
    event.preventDefault();
    setOpen(true);
    look();
  };
  // Its page can get lost on the way. Then it is asked for again, twice at most, while the picture stays.
  const load = () => { setLost(false); if (frame.current) frame.current.src = address; };
  const came = () => {
    let page = null;
    try { page = frame.current.contentDocument.documentElement.dataset.home; } catch { /* the page of the browser that says so */ }
    if (page === app) { tries.current = 0; setThere(true); frame.current.contentWindow.focus(); }
    else if (tries.current < 2) { tries.current += 1; window.setTimeout(load, 600 * tries.current); }
    else { tries.current = 0; setLost(true); }
  };
  const end = () => { tries.current = 0; setOpen(false); setThere(false); setLost(false); window.requestAnimationFrame(() => start.current?.focus({ preventScroll: true })); };
  return <div className="stage is-app" ref={stage} data-there={there || undefined}>
    <div className="stage-window" ref={box}>
      <AppPicture {...picture} alt={alt} />
      {open && <iframe ref={frame} src={address} title={name} allow="clipboard-read; clipboard-write; fullscreen" onLoad={came} />}
    </div>
    {open ? <div className="stage-start stage-bar"><span role="status">{lost ? `${name} could not be loaded` : `${name}, running in your browser`}</span><div>
      {lost && <button type="button" onClick={load}><FiRotateCw aria-hidden="true" />Try again</button>}
      {!lost && document.fullscreenEnabled && <button type="button" onClick={() => frame.current.requestFullscreen().catch(() => {})}><FiMaximize2 aria-hidden="true" />Full screen</button>}
      <button type="button" onClick={end}><FiX aria-hidden="true" />Close</button>
    </div></div>
      : <div className="stage-start"><a className="pill" ref={start} href={address} onClick={begin}><FiPlay aria-hidden="true" />Try it in your browser</a><span>Loads Python the first time, about 5 MB. <span className="for-phones">Hold your phone sideways for it.</span></span></div>}
  </div>;
}

// The newest version is always at this address. `size` in MB.
export function AppDownload({ repo, size }) {
  if (!DOWNLOADS) return null;
  return <a className="pill" href={`${repo.url}/releases/latest/download/${repo.file}`}><FiDownload aria-hidden="true" />Download for Windows ({size} MB)</a>;
}
