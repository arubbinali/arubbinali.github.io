import React, { useEffect, useRef } from "react";
import sky from "../assets/sky/sky.avif";
import skyWebp from "../assets/sky/sky.webp";
import small from "../assets/sky/sky-small.avif";
import smallWebp from "../assets/sky/sky-small.webp";
import tall from "../assets/sky/sky-tall.avif";
import tallWebp from "../assets/sky/sky-tall.webp";
import { afterIntro } from "../intro/playing";
import "./siteSky.css";

const TALL = "(max-aspect-ratio: 13/20)";

// The moving clouds (sky.worker.js) take over from the picture once there is time for them. Without
// what they need, the picture stays, and sways a little.
function smoke(host) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (calm.matches || typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || !("transferControlToOffscreen" in HTMLCanvasElement.prototype)) return () => {};
  let worker = null, sheet = null, timer = 0;
  const room = () => { const { innerWidth: wide, innerHeight: high } = window, ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(2.6e6 / (wide * high))); return [Math.round(wide * ratio), Math.round(high * ratio)]; };
  const end = () => { worker?.terminate(); sheet?.remove(); worker = sheet = null; delete host.dataset.moves; };
  const begin = () => {
    sheet = document.createElement("canvas");
    host.append(sheet);
    try {
      worker = new Worker(new URL("./sky.worker.js", import.meta.url));
      worker.onerror = end;
      worker.onmessage = ({ data }) => { if (data === "here") host.dataset.moves = ""; else end(); };
      const far = sheet.transferControlToOffscreen();
      worker.postMessage({ sheet: far, room: room(), picture: new URL(skyWebp, window.location.href).href }, [far]);
    } catch { end(); }
  };
  const size = () => worker?.postMessage(room()), stop = () => { if (calm.matches) end(); };
  const off = afterIntro(() => { timer = window.setTimeout(begin, 900); });
  window.addEventListener("resize", size);
  calm.addEventListener("change", stop);
  return () => { off(); window.clearTimeout(timer); window.removeEventListener("resize", size); calm.removeEventListener("change", stop); end(); };
}

// The clouds from the end of the main page, behind every other page. They are the very same sky,
// first as a picture, which lies there from the first moment, and then moving like smoke. It
// follows the pointer a little, and steps back once you read on. Where the pointer is they are lit
// from within: only the clouds, the dark between them stays dark.
export default function SiteSky({ lamp: strength = "soft" }) {
  const drift = useRef(null), lamp = useRef(null), clouds = useRef(null);
  useEffect(() => smoke(clouds.current), []);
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
      <div className="site-sky-clouds" ref={clouds}><picture>
        <source media={TALL} type="image/avif" srcSet={tall} />
        <source media={TALL} type="image/webp" srcSet={tallWebp} />
        <source type="image/avif" srcSet={`${small} 1792w, ${sky} 3072w`} sizes="112vw" />
        <source type="image/webp" srcSet={`${smallWebp} 1792w, ${skyWebp} 3072w`} sizes="112vw" />
        <img src={smallWebp} alt="" decoding="async" draggable="false" />
      </picture></div>
    </div>
    <div className="site-sky-lamp" data-strength={strength} ref={lamp} />
  </div>;
}
