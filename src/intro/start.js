import { play } from "./play";

// Puts a canvas into `host` and plays the word on it, in a worker where the browser knows how to.
// Returns the same handles either way.
export function start(host, look, tell) {
  const sheet = () => host.appendChild(document.createElement("canvas"));
  const canvas = sheet();
  const here = () => play(canvas, look, tell);
  if (!canvas.transferControlToOffscreen || typeof Worker === "undefined") return here();
  let worker, plain = null, begun = false;
  try { worker = new Worker(new URL("./word.worker.js", import.meta.url)); } catch { return here(); }
  // Some browsers can hand a canvas over, but not draw on it there. Then it is done here after all.
  const instead = () => {
    worker.terminate();
    if (begun || plain) { tell("lost"); return; }
    canvas.remove();
    try { plain = play(sheet(), look, tell); } catch { tell("lost"); }
  };
  worker.onmessage = ({ data }) => { if (data === "lost") instead(); else { begun = true; tell(data); } };
  worker.onerror = instead;
  const paper = canvas.transferControlToOffscreen();
  worker.postMessage(["play", paper, look], [paper]);
  const pass = (what) => (...values) => { if (plain) plain[what](...values); else worker.postMessage([what, ...values]); };
  return { room: pass("room"), point: pass("point"), leave: pass("leave"), settle: pass("settle"), end: () => { plain?.end(); worker.terminate(); } };
}
