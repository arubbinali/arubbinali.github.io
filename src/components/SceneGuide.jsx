import React, { useEffect, useRef, useState } from "react";
import { CHAPTERS, chapterAt } from "../scene/timeline.js";
import { glideTo } from "../smoothScroll";
import "./sceneGuide.css";

const number = new Intl.NumberFormat("en-US");

// The small type beside the forms. All of it is true: read from the running scene, or the
// very formula that part is drawn with.
function facts(stage) {
  const { scene, p } = stage;
  if (!scene?.ready) return [];
  const { shot } = scene;
  const count = `${number.format(scene.particles.mesh.count)} particles`;
  if (p < 0.4) return [count, "scatter r = √(−2 ln u)"];
  if (p < 1.55) return [count, "orbits ω = √(GM / r³)"];
  if (p < 3.4) return ["light paths u″ = 1.5 rₛu² − u", `up to ${scene.stepsPerRay} steps per ray`, `camera at ${shot.distance.toFixed(1)} rₛ, ${(90 - shot.tilt).toFixed(0)}° up`];
  if (p < 4.3) return [count, "arms θ = −3.35 ln(r / 4)"];
  const { places } = scene.stars, soon = places.filter((place) => place.soon).length;
  return [`${places.length - soon} named stars, ${soon} to come`, count, "arms θ = −3.35 ln(r / 4)"];
}

export default function SceneGuide({ stage }) {
  const [chapter, setChapter] = useState(0);
  const list = useRef(null), hint = useRef(null);

  useEffect(() => {
    let shown = 0, text = "", wait = 0;
    return stage.watch((_, dt) => {
      const next = chapterAt(stage.p);
      if (next !== shown) { shown = next; setChapter(next); }
      hint.current?.toggleAttribute("data-gone", stage.p > 0.06);
      wait -= dt;
      if (wait > 0 || !list.current) return;
      wait = 0.12;
      const lines = facts(stage), joined = lines.join("\n");
      if (joined === text) return;
      text = joined;
      list.current.textContent = joined;
    });
  }, [stage]);

  const go = (at) => glideTo(stage.scrollTop(at), 1.2 + 0.75 * Math.abs(at - stage.p));

  return <>
    <nav className="scene-rail" aria-label="Parts of the scene">
      {CHAPTERS.map((part, i) => <button key={part.id} type="button" aria-current={chapter === i ? "step" : undefined} onClick={() => go(part.at)}>
        <span>{part.label}</span>
      </button>)}
    </nav>
    <p className="scene-facts" aria-hidden="true" ref={list} />
    <button type="button" className="scene-hint" ref={hint} aria-label="Scroll down to the black hole" onClick={() => go(CHAPTERS[1].at)}>
      <svg aria-hidden="true" viewBox="0 0 16 24" fill="none"><rect x=".75" y=".75" width="14.5" height="22.5" rx="7.25" stroke="currentColor" strokeWidth="1.5" /><circle cx="8" cy="7.5" r="2" /></svg>
      <span>Scroll<i> down</i></span>
    </button>
  </>;
}
