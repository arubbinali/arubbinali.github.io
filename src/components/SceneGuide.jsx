import React, { useCallback, useEffect, useRef, useState } from "react";
import { CHAPTERS, LENGTH, WHITE, chapterAt, ease, track } from "../scene/timeline.js";
import { glideTo } from "../smoothScroll";
import "./sceneGuide.css";

// All of the way at once: where it is after so many seconds. Both ways it lingers where the spiral
// is full. Going down, the light then rises quickly and sinks slowly.
const THERE = 5.2, BACK = 4.6;
const DOWN = track([0, 0], [0.8, 0.32], [2, 0.92], [2.75, 1.13], [3.45, WHITE], [4.4, 1.73], [THERE, LENGTH]);
const UP = track([0, LENGTH], [0.95, 1.5], [1.2, 1.4], [2.05, 1.06], [2.6, 0.92], [3.9, 0.25], [BACK, 0]);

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

  // From wherever the page is on that way.
  const go = useCallback((at) => {
    const [way, end] = at ? [DOWN, THERE] : [UP, BACK], here = stage.scrolled(), top = window.scrollY, goal = stage.scrollTop(at);
    const more = Math.max(0, top - stage.scrollTop(LENGTH)); // so far down a long list
    let from = 0;
    while (from < end && (at ? way(from) < here : way(from) > here)) from += 0.02;
    const takes = Math.max(0.9, end - from);
    glideTo(goal, takes, (t) => (stage.scrollTop(way(from + t * takes)) + more * (1 - ease(0, 0.9, t * takes)) - top) / (goal - top || 1));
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
