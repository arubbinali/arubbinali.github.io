import React, { useCallback, useEffect, useRef, useState } from "react";
import { CHAPTERS, LENGTH, chapterAt, track } from "../scene/timeline.js";
import { isOpen } from "../locks/locks";
import { glideTo } from "../smoothScroll";
import "./sceneGuide.css";

// All of the way at once, in seconds, and where it is at which moment. Going down it takes its
// time where the spiral is, is quick while the screen turns white, and calm when the dark spreads.
const THERE = 5.8, BACK = 4.6;
const DOWN = track([0, 0], [0.15, 0.124], [0.47, 0.38], [0.65, 0.56], [0.71, 0.607], [1, 1]), UP = track([0, 0], [0.27, 0.393], [0.42, 0.55], [0.8, 0.88], [1, 1]);

const number = new Intl.NumberFormat("en-US");

// The small type in the corner. All of it is true: read from the running scene and the list of
// pages, or the very formula that part is drawn with.
function facts(stage, places) {
  const { scene, p } = stage, locked = places.filter((place) => place.locked).length;
  if (stage.landed) return [`${places.length} pages`, isOpen() ? "all of them open" : `${locked} need the password`];
  if (!scene?.ready) return [];
  return [`${number.format(scene.count)} particles`, p < 0.4 ? "scatter r = √(−2 ln u)" : "orbits ω = √(GM / r³)"];
}

// The marks at the side, the invitation to scroll, the button down to the directory, and the
// small type.
export default function SceneGuide({ stage, places }) {
  const [chapter, setChapter] = useState(0);
  const list = useRef(null), hint = useRef(null);
  const last = chapter === CHAPTERS.length - 1;

  useEffect(() => {
    let shown = 0, text = "", wait = 0;
    return stage.watch((_, dt) => {
      const next = chapterAt(stage.p);
      if (next !== shown) { shown = next; setChapter(next); }
      hint.current?.toggleAttribute("data-gone", stage.p > 0.06);
      wait -= dt;
      if (wait > 0 || !list.current) return;
      wait = 0.12;
      const joined = facts(stage, places).join("\n");
      if (joined === text) return;
      text = joined;
      list.current.textContent = joined;
    });
  }, [stage, places]);

  const go = useCallback((at) => {
    const far = Math.abs(at - stage.p) / LENGTH, whole = far > 0.9;
    glideTo(stage.scrollTop(at), whole ? (at ? THERE : BACK) : 0.8 + 3.6 * far, whole ? (at ? DOWN : UP) : undefined);
  }, [stage]);

  return <>
    <nav className="scene-rail" aria-label="Parts of the page">
      {CHAPTERS.map((part, i) => <button key={part.id} type="button" aria-current={chapter === i ? "step" : undefined} onClick={() => go(part.at)}>
        <span>{part.label}</span>
      </button>)}
    </nav>
    <p className="scene-facts" aria-hidden="true" ref={list} />
    <button type="button" className="directory-toggle" data-down={last || undefined} onClick={() => go(last ? 0 : LENGTH)}
      aria-label={last ? "Back up to Home" : "Down to the directory"}>
      <span className="directory-lines" aria-hidden="true"><i /><i /><i /></span>
      <span className="directory-words" aria-hidden="true"><span aria-hidden={last || undefined}>Directory</span><span aria-hidden={!last || undefined}>Back up</span></span>
    </button>
    <button type="button" className="scene-hint" ref={hint} aria-label="Scroll down to the directory" onClick={() => go(LENGTH)}>
      <svg aria-hidden="true" viewBox="0 0 16 24" fill="none"><rect x=".75" y=".75" width="14.5" height="22.5" rx="7.25" stroke="currentColor" strokeWidth="1.5" /><circle cx="8" cy="7.5" r="2" /></svg>
      <span>Scroll<i> down</i></span>
    </button>
  </>;
}
