import React, { useCallback, useEffect, useRef, useState } from "react";
import { CHAPTERS, LENGTH, chapterAt, track } from "../scene/timeline.js";
import { glideTo } from "../smoothScroll";
import "./sceneGuide.css";

// All of the way at once, in seconds, and where it is at which moment. Going down it takes its
// time where the spiral is, is quick while the screen turns white, and calm when the dark spreads.
const THERE = 5.8, BACK = 4.6;
const DOWN = track([0, 0], [0.15, 0.124], [0.47, 0.38], [0.65, 0.56], [0.71, 0.607], [1, 1]), UP = track([0, 0], [0.27, 0.393], [0.42, 0.55], [0.8, 0.88], [1, 1]);

// Where the buttons in the middle do not come down to the foot of the screen (gatewayScene.css).
const small = window.matchMedia("(max-width: 900px), (max-height: 520px)");

// The marks at the side, the invitation to scroll, and the button down to the directory.
export default function SceneGuide({ stage }) {
  const [chapter, setChapter] = useState(0);
  const hint = useRef(null);
  const last = chapter === CHAPTERS.length - 1;

  useEffect(() => {
    let shown = 0;
    return stage.watch(() => {
      const next = chapterAt(stage.p);
      if (next !== shown) { shown = next; setChapter(next); }
      // It makes room for those buttons. Without them it stays, all the way down to the directory.
      hint.current?.toggleAttribute("data-gone", small.matches ? next > 0 : stage.p > 0.06);
    });
  }, [stage]);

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
