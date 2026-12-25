import { useCallback, useEffect, useState } from "react";

const LEAST = { width: 480, height: 320 }, TOP = 64;
let kept = null; // where it was left, for as long as the site is open

// Inside the room it is in, with at least its bar within reach.
function hold({ left, top, width, height }, room) {
  const wide = Math.max(LEAST.width, Math.min(width, room.clientWidth - 16)), high = Math.max(LEAST.height, Math.min(height, room.clientHeight - TOP - 8));
  return { width: wide, height: high, left: Math.max(140 - wide, Math.min(left, room.clientWidth - 140)), top: Math.max(TOP, Math.min(top, room.clientHeight - 52)) };
}

// A window one can move by its bar and size by its edges. While it moves only its own style is
// touched; what it holds is not drawn anew.
export function useBox(frame, off) {
  const [box, setBox] = useState(kept);
  useEffect(() => {
    const fit = () => { const room = frame.current?.parentElement; if (kept && room) { kept = hold(kept, room); setBox(kept); } };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [frame]);

  const grab = useCallback((edge) => (event) => {
    if (off || event.button !== 0 || event.pointerType === "touch" || (edge === "move" && event.target.closest("button, a, input"))) return;
    const node = frame.current, room = node.parentElement, from = { left: node.offsetLeft, top: node.offsetTop, width: node.offsetWidth, height: node.offsetHeight }, start = { x: event.clientX, y: event.clientY };
    let next = null;
    const move = (now) => {
      const dx = now.clientX - start.x, dy = now.clientY - start.y;
      if (!next && Math.hypot(dx, dy) < 4) return;
      now.preventDefault();
      const want = { ...from }, side = edge === "move" ? "" : edge;
      if (!side) { want.left += dx; want.top += dy; }
      if (side.includes("e")) want.width = Math.max(LEAST.width, from.width + dx);
      if (side.includes("s")) want.height = Math.max(LEAST.height, from.height + dy);
      if (side.includes("w")) { want.width = Math.max(LEAST.width, from.width - dx); want.left = from.left + from.width - want.width; }
      if (side.includes("n")) { const top = Math.max(TOP, from.top + dy); want.height = Math.max(LEAST.height, from.top + from.height - top); want.top = from.top + from.height - want.height; }
      next = hold(want, room);
      node.dataset.moving = "";
      for (const one of ["left", "top", "width", "height"]) node.style[one] = `${next[one]}px`;
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      delete node.dataset.moving;
      if (next) { kept = next; setBox(next); }
    };
    if (edge !== "move") event.preventDefault();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }, [frame, off]);
  return [box, grab];
}
