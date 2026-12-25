import React, { useEffect, useRef } from "react";
import sky from "../assets/sky/sky.avif";
import skyWebp from "../assets/sky/sky.webp";
import small from "../assets/sky/sky-small.avif";
import smallWebp from "../assets/sky/sky-small.webp";
import tall from "../assets/sky/sky-tall.avif";
import tallWebp from "../assets/sky/sky-tall.webp";
import "./siteSky.css";

const TALL = "(max-aspect-ratio: 13/20)";

// The clouds from the end of the main page, behind every other page. They are the very same sky,
// as a picture: so it costs nothing, and lies there from the first moment. It drifts by itself,
// follows the pointer a little, and steps back once you read on. Where the pointer is they are lit
// from within: only the clouds, the dark between them stays dark.
export default function SiteSky({ lamp: strength = "soft" }) {
  const drift = useRef(null), lamp = useRef(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce), (hover: none)").matches) return undefined;
    const goal = { x: 0, y: 0 }, at = { x: 0, y: 0 }, light = { x: 0, y: 0 };
    let frame = 0, last = 0;
    const move = (now) => {
      const gone = Math.min(0.05, (now - last) / 1000), soon = 1 - Math.exp(-gone * 2.6), sooner = 1 - Math.exp(-gone * 4.2);
      last = now;
      light.x += (goal.x - light.x) * sooner;
      light.y += (goal.y - light.y) * sooner;
      if (lamp.current) lamp.current.style.transform = `translate3d(${(light.x * 50).toFixed(2)}vw, ${(light.y * 50).toFixed(2)}vh, 0)`;
      at.x += (goal.x - at.x) * soon;
      at.y += (goal.y - at.y) * soon;
      if (drift.current) drift.current.style.transform = `translate3d(${(at.x * -0.9).toFixed(3)}%, ${(at.y * -0.9).toFixed(3)}%, 0)`;
      frame = Math.abs(goal.x - at.x) + Math.abs(goal.y - at.y) > 0.002 ? window.requestAnimationFrame(move) : 0;
    };
    const point = (event) => {
      goal.x = (event.clientX / window.innerWidth) * 2 - 1;
      goal.y = (event.clientY / window.innerHeight) * 2 - 1;
      if (lamp.current && !("on" in lamp.current.dataset)) { lamp.current.dataset.on = ""; light.x = goal.x; light.y = goal.y; }
      if (!frame) { last = performance.now(); frame = window.requestAnimationFrame(move); }
    };
    window.addEventListener("pointermove", point, { passive: true });
    return () => { window.removeEventListener("pointermove", point); window.cancelAnimationFrame(frame); };
  }, []);
  return <div className="site-sky" aria-hidden="true">
    <div className="site-sky-drift" ref={drift}>
      <picture>
        <source media={TALL} type="image/avif" srcSet={tall} />
        <source media={TALL} type="image/webp" srcSet={tallWebp} />
        <source type="image/avif" srcSet={`${small} 1792w, ${sky} 3072w`} sizes="112vw" />
        <source type="image/webp" srcSet={`${smallWebp} 1792w, ${skyWebp} 3072w`} sizes="112vw" />
        <img src={smallWebp} alt="" decoding="async" draggable="false" />
      </picture>
    </div>
    <div className="site-sky-lamp" data-strength={strength} ref={lamp} />
  </div>;
}
