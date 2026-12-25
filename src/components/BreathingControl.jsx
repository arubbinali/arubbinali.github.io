import React, { useEffect, useRef, useState } from "react";
import { MODE_FRAMES, paintFrame, resolvePreset } from "thinking-orbs/engine";

const SIZE = 20, BOX = 30; // of the orb's design, and of the canvas it grows and shrinks in
const { mode, speed, opts } = resolvePreset("composing", SIZE);

// Breathing, or Holding: whether the scene moves by itself. The orb takes the same breath
// as the scene. It is the one from the header of the other pages, painted by the same code,
// but together with the scene's pictures: its own component, like a CSS animation, has the
// whole page put together again on every step of a fast screen.
export default function BreathingControl({ stage, still }) {
  const [holding, setHolding] = useState(false);
  const orb = useRef(null), label = useRef(null);

  // With reduced motion everything holds still until somebody asks it to breathe.
  useEffect(() => { if (still) setHolding(true); }, [still]);
  useEffect(() => { stage.holding = holding; }, [stage, holding]);

  useEffect(() => {
    const canvas = orb.current, pen = canvas.getContext("2d");
    const sharp = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(BOX * sharp);
    let time = 0.6, since = 1, breath = -1;
    return stage.watch((_, dt) => {
      if (!stage.holding) time += dt;
      since += dt;
      if (since < 0.03 || stage.paused || (stage.holding && Math.abs(stage.breath - breath) < 0.002)) return;
      since = 0;
      breath = stage.breath;
      const scale = sharp * (1.08 + 0.24 * breath), edge = (canvas.width - SIZE * scale) / 2;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, canvas.width, canvas.height);
      pen.setTransform(scale, 0, 0, scale, edge, edge);
      paintFrame(pen, MODE_FRAMES[mode](SIZE, time * speed, opts), true);
      label.current.style.backgroundPosition = `${(100 - ((time / 2.8) % 1) * 100).toFixed(1)}% 0`; // a light goes through the word
    });
  }, [stage]);

  return <button type="button" className="gateway-breathing" onClick={() => setHolding((on) => !on)}
    aria-label={holding ? "Holding: let the scene breathe" : "Breathing: hold the scene still"}>
    <span className="gateway-thinking-orb" aria-hidden="true"><canvas ref={orb} /></span>
    <span className="gateway-breathing-label" ref={label}>{holding ? "Holding" : "Breathing"}</span>
  </button>;
}
