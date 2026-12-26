import React, { useEffect, useRef } from "react";
import sky from "../assets/sky/sky.avif";
import skyWebp from "../assets/sky/sky.webp";
import small from "../assets/sky/sky-small.avif";
import smallWebp from "../assets/sky/sky-small.webp";
import tall from "../assets/sky/sky-tall.avif";
import tallWebp from "../assets/sky/sky-tall.webp";
import tallLight from "../assets/sky/tall-light.avif";
import tallThrough from "../assets/sky/tall-through.avif";
import wideLight from "../assets/sky/wide-light.avif";
import wideThrough from "../assets/sky/wide-through.avif";
import { afterIntro } from "../intro/playing";
import "./siteSky.css";

const TALL = "(max-aspect-ratio: 13/20)", CALM = "(prefers-reduced-motion: reduce)";

// The nebula that moves (sky.worker.js) takes over from the still once there is time for it. Without
// what it needs, the still stays. Answers with a way to tell it something, and one to end it.
function space(host) {
  const calm = window.matchMedia(CALM), upright = window.matchMedia(TALL);
  let worker = null, sheet = null, timer = 0;
  const tell = (what) => worker?.postMessage(what);
  if (calm.matches || typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || !("transferControlToOffscreen" in HTMLCanvasElement.prototype)) return { tell, end: () => {} };
  const room = () => { const { innerWidth: wide, innerHeight: high } = window, ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(2.6e6 / (wide * high))); return [Math.round(wide * ratio), Math.round(high * ratio)]; };
  const end = () => { worker?.terminate(); sheet?.remove(); worker = sheet = null; delete host.dataset.moves; };
  const begin = () => {
    end();
    if (calm.matches) return;
    sheet = document.createElement("canvas");
    host.append(sheet);
    try {
      worker = new Worker(new URL("./sky.worker.js", import.meta.url));
      worker.onerror = end;
      worker.onmessage = ({ data }) => { if (data === "here") host.dataset.moves = ""; else end(); };
      const far = sheet.transferControlToOffscreen();
      worker.postMessage({ sheet: far, room: room(), pictures: (upright.matches ? [tallLight, tallThrough] : [wideLight, wideThrough]).map((one) => new URL(one, window.location.href).href) }, [far]);
    } catch { end(); }
  };
  const size = () => tell({ room: room() });
  const off = afterIntro(() => { timer = window.setTimeout(begin, 900); });
  window.addEventListener("resize", size);
  calm.addEventListener("change", begin);
  upright.addEventListener("change", begin);
  return { tell, end: () => { off(); window.clearTimeout(timer); window.removeEventListener("resize", size); calm.removeEventListener("change", begin); upright.removeEventListener("change", begin); end(); } };
}

// The nebula from the end of the main page, behind every other page. It is the very same one, first as
// a still, which lies there from the first moment, and then in depth: it follows the pointer and the
// scrolling a little, what is near more than what is far, and steps back once you read on. Where the
// pointer is the clouds are lit from within: only they, the dark between them stays dark.
export default function SiteSky({ lamp: strength = "soft" }) {
  const lamp = useRef(null), clouds = useRef(null);
  useEffect(() => {
    const { tell, end } = space(clouds.current), goal = { x: 0, y: 0 }, light = { x: 0, y: 0 };
    let frame = 0, last = 0;
    const move = (now) => {
      const soon = 1 - Math.exp(-Math.min(0.05, (now - last) / 1000) * 4.2);
      last = now;
      light.x += (goal.x - light.x) * soon;
      light.y += (goal.y - light.y) * soon;
      if (lamp.current) lamp.current.style.transform = `translate3d(${(light.x * 50).toFixed(2)}vw, ${(light.y * 50).toFixed(2)}vh, 0)`;
      frame = Math.abs(goal.x - light.x) + Math.abs(goal.y - light.y) > 0.002 ? window.requestAnimationFrame(move) : 0;
    };
    const point = (event) => {
      goal.x = (event.clientX / window.innerWidth) * 2 - 1;
      goal.y = (event.clientY / window.innerHeight) * 2 - 1;
      tell({ at: goal });
      if (lamp.current && !("on" in lamp.current.dataset)) { lamp.current.dataset.on = ""; light.x = goal.x; light.y = goal.y; }
      if (!frame) { last = performance.now(); frame = window.requestAnimationFrame(move); }
    };
    // It rises a little the farther down one gets, but never by more than a little.
    const scroll = () => tell({ at: { down: Math.tanh(window.scrollY / (3 * window.innerHeight)) } });
    const pointer = window.matchMedia(`(hover: hover) and (prefers-reduced-motion: no-preference)`).matches;
    if (pointer) window.addEventListener("pointermove", point, { passive: true });
    window.addEventListener("scroll", scroll, { passive: true });
    return () => { end(); window.removeEventListener("pointermove", point); window.removeEventListener("scroll", scroll); window.cancelAnimationFrame(frame); };
  }, []);
  return <div className="site-sky" aria-hidden="true">
    <div className="site-sky-drift">
      <div className="site-sky-clouds" ref={clouds}><picture>
        <source media={TALL} type="image/avif" srcSet={tall} />
        <source media={TALL} type="image/webp" srcSet={tallWebp} />
        <source media={CALM} type="image/avif" srcSet={sky} />
        <source media={CALM} type="image/webp" srcSet={skyWebp} />
        <source type="image/avif" srcSet={small} />
        <img src={smallWebp} alt="" decoding="async" draggable="false" />
      </picture></div>
    </div>
    <div className="site-sky-lamp" data-strength={strength} ref={lamp} />
  </div>;
}
