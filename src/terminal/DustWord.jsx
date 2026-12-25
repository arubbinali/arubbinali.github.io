import React, { useEffect, useRef } from "react";

const REACH = 58; // how far around the pointer the dust makes way
const ease = (t) => 1 - (1 - t) ** 4;

// Where the grains of a word lie: one in every small square of a grid, anywhere inside it, as long
// as there is letter at that spot. So it is dust and still has the edges of the letters.
function grainsOf(word, size) {
  const pitch = Math.max(0.95, size / 100), scale = 3, sheet = document.createElement("canvas"), paint = sheet.getContext("2d", { willReadFrequently: true });
  const font = `600 ${size * scale}px Montserrat, sans-serif`;
  paint.font = font;
  const width = Math.ceil(paint.measureText(word).width / scale) + 4, height = Math.ceil(size * 1.06);
  sheet.width = width * scale; sheet.height = height * scale;
  paint.font = font;
  paint.fillText(word, 2 * scale, size * scale * 0.86);
  const { data } = paint.getImageData(0, 0, sheet.width, sheet.height), grains = [];
  for (let v = 0; v * pitch < height; v += 1) for (let u = 0; u * pitch < width; u += 1) {
    const x = (u + Math.random()) * pitch, y = (v + Math.random()) * pitch, at = Math.min(sheet.height - 1, Math.floor(y * scale)) * sheet.width + Math.min(sheet.width - 1, Math.floor(x * scale));
    if (data[at * 4 + 3] < 128) continue;
    const loose = Math.random() < 0.035, turn = Math.random() * Math.PI * 2, off = loose ? 2 + Math.random() * 7 : 0; // some never quite settle
    grains.push({ x: x + Math.cos(turn) * off, y: y + Math.sin(turn) * off, r: pitch * (loose ? 0.36 : 0.42 + Math.random() * 0.3), a: loose ? 0.45 : 0.5 + Math.random() * 0.5 });
  }
  return { grains, width, height };
}

// The word above the first list: loose dust that comes in from all sides and stands as letters. It
// makes way for the pointer. Nothing is drawn while nothing moves.
export default function DustWord({ on = true, word = "doaor" }) {
  const canvas = useRef(null);
  useEffect(() => {
    const node = canvas.current, paint = node?.getContext("2d");
    if (!on || !paint) return undefined;
    const quiet = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let grains = [], width = 0, height = 0, ratio = 1, picture = null, pixels = null, light = null, colour = 0, began = 0, last = 0, frame = 0, gone = false, pointer = null;

    const lay = () => {
      width = node.offsetWidth; height = node.offsetHeight; ratio = Math.min(3, window.devicePixelRatio || 1);
      grains = []; picture = null;
      if (!width || !height) return;
      node.width = Math.round(width * ratio); node.height = Math.round(height * ratio);
      picture = paint.createImageData(node.width, node.height); pixels = new Uint32Array(picture.data.buffer); light = new Float32Array(pixels.length);
      const [red, green, blue] = window.getComputedStyle(node).color.match(/[\d.]+/g).map(Number);
      colour = (blue << 16) | (green << 8) | red;
      const size = Math.min(104, width / 3.4, height * 0.8), made = grainsOf(word, size), top = (height - made.height) / 2 + size * 0.03, mid = made.width / 2;
      grains = made.grains.map((grain) => {
        // Each from the side it faces, or now and then from anywhere.
        const x = grain.x - 2, y = grain.y + top, turn = Math.random() < 0.22 ? Math.random() * Math.PI * 2 : Math.atan2(grain.y - made.height / 2, (grain.x - mid) * 0.6) + (Math.random() - 0.5) * 1.5;
        const far = 0.55 + Math.random() * 0.6;
        return { ...grain, x, y, fx: x + Math.cos(turn) * width * far * 0.7, fy: y + Math.sin(turn) * Math.max(height, 160) * far, bend: (Math.random() - 0.5) * 120, wait: Math.random() * 0.5, take: 0.95 + Math.random() * 0.75, ox: 0, oy: 0, vx: 0, vy: 0 };
      });
    };

    // One grain as a round spot of light, with soft edges at any size.
    const dot = (x, y, r, a) => {
      const wide = picture.width, high = picture.height, reach = r + 0.5, left = Math.max(0, Math.ceil(x - reach)), right = Math.min(wide - 1, Math.floor(x + reach)), low = Math.min(high - 1, Math.floor(y + reach));
      for (let v = Math.max(0, Math.ceil(y - reach)); v <= low; v += 1) for (let u = left; u <= right; u += 1) {
        const cover = reach - Math.sqrt((u - x) ** 2 + (v - y) ** 2);
        if (cover > 0) light[v * wide + u] += a * Math.min(1, cover);
      }
    };

    const draw = (now) => {
      frame = 0;
      if (!picture) return;
      const time = quiet ? 9 : (now - began) / 1000, step = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
      last = now;
      let moves = time < 2.3;
      light.fill(0);
      for (const grain of grains) {
        const t = Math.min(1, Math.max(0, (time - grain.wait) / grain.take)), k = ease(t), swing = Math.sin(Math.PI * k) * grain.bend * (1 - k);
        let x = grain.fx + (grain.x - grain.fx) * k + swing * 0.5, y = grain.fy + (grain.y - grain.fy) * k - swing * 0.4;
        if (pointer || grain.ox || grain.oy) {
          if (pointer && t === 1) {
            const dx = x + grain.ox - pointer.x, dy = y + grain.oy - pointer.y, d = Math.hypot(dx, dy) || 1;
            if (d < REACH) { const push = (1 - d / REACH) ** 2 * 5200; grain.vx += (dx / d) * push * step; grain.vy += (dy / d) * push * step; }
          }
          grain.vx += (-grain.ox * 95 - grain.vx * 13) * step; grain.vy += (-grain.oy * 95 - grain.vy * 13) * step;
          grain.ox += grain.vx * step; grain.oy += grain.vy * step;
          if (!pointer && Math.abs(grain.ox) + Math.abs(grain.oy) < 0.04 && Math.abs(grain.vx) + Math.abs(grain.vy) < 0.6) { grain.ox = 0; grain.oy = 0; grain.vx = 0; grain.vy = 0; } else moves = true;
          x += grain.ox; y += grain.oy;
        }
        const seen = Math.min(1, t * 2.4) * grain.a * (t < 1 ? 0.55 + 0.45 * k : 1);
        if (seen > 0.02) dot(x * ratio - 0.5, y * ratio - 0.5, grain.r * ratio * (0.7 + 0.3 * k), seen);
      }
      for (let i = 0; i < light.length; i += 1) pixels[i] = light[i] ? ((Math.min(255, light[i] * 255) << 24) | colour) >>> 0 : 0;
      paint.putImageData(picture, 0, 0);
      if (moves && !gone) frame = window.requestAnimationFrame(draw);
    };
    const wake = () => { if (!frame && !gone) { last = performance.now(); frame = window.requestAnimationFrame(draw); } };
    const begin = () => {
      if (gone) return;
      lay();
      if (!began) began = performance.now();
      wake();
    };
    let ready = false;
    (document.fonts?.load("600 40px Montserrat") || Promise.resolve()).catch(() => {}).then(() => { ready = true; begin(); });
    const fit = new ResizeObserver(() => { if (ready && (node.offsetWidth !== width || node.offsetHeight !== height)) { began ||= 1; begin(); } });
    fit.observe(node);
    const area = node.parentElement, move = (event) => { if (quiet || event.pointerType === "touch") return; const box = node.getBoundingClientRect(); pointer = { x: event.clientX - box.left, y: event.clientY - box.top }; wake(); }, leave = () => { pointer = null; };
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", leave);
    return () => { gone = true; window.cancelAnimationFrame(frame); fit.disconnect(); area.removeEventListener("pointermove", move); area.removeEventListener("pointerleave", leave); };
  }, [on, word]);
  return <canvas ref={canvas} aria-hidden="true" />;
}
