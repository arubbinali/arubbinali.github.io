// Heavy things (a whole page inside the page, a film) begin when the page stands still, and not in the middle of a movement.
let moved = -Infinity;
if (typeof window !== "undefined") window.addEventListener("scroll", () => { moved = performance.now(); }, { passive: true });

// Runs at once if nothing moves, or as soon as nothing has moved for a moment. Returns how to call it off.
export function whenStill(run, pause = 180) {
  let timer = 0;
  const look = () => { const left = moved + pause - performance.now(); if (left > 0) timer = window.setTimeout(look, left); else run(); };
  look(); return () => window.clearTimeout(timer);
}
