import React, { useEffect, useRef, useState } from "react";
import { BURST, CHAPTERS, chapterAt, fronts } from "../scene/timeline.js";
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
  if (p < 3.35) return ["light paths u″ = 1.5 rₛu² − u", `up to ${scene.stepsPerRay} steps per ray`, `camera at ${shot.distance.toFixed(1)} rₛ, ${(90 - shot.tilt).toFixed(0)}° above the disc`];
  if (p < BURST) return ["x′ = (z − 0.7)x − 3.5y", "y′ = 3.5x + (z − 0.7)y", "z′ = 0.6 + 0.95z − z³/3 − r²(1 + z/4) + zx³/10"];
  if (p < 5.2) return fronts(shot).paper > 0 ? [count, "printed as a negative"] : [count];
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
      hint.current?.classList.toggle("is-gone", stage.p > 0.06);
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
    <p className="scene-hint" aria-hidden="true" ref={hint}>Scroll</p>
  </>;
}
