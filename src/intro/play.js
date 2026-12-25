import { COME, STAND, Word } from "./word";

// Plays the word on a canvas, on the page itself or in a worker, and tells how far it is: "here"
// with the first picture, "stands" when it has been seen, "gone" when nothing is left of it.
export function play(canvas, { width, height, ratio, ink, accent }, tell) {
  const word = new Word(canvas, width, height, ratio);
  let frame = 0, last = 0, here = false, stood = false, late = 0;
  const end = () => { cancelAnimationFrame(frame); word.free(); };
  const run = (now) => {
    frame = requestAnimationFrame(run);
    if (!word.ready) return;
    const gone = last ? (now - last) / 1000 : 1 / 120;
    last = now;
    word.step(Math.min(0.04, gone));
    word.draw(ink, accent);
    // A slow graphics chip gets fewer grains. One long wait is no reason yet.
    late = gone > 0.021 ? late + 1 : Math.max(0, late - 0.5);
    if (late > 4) { late = 0; word.thin(); }
    if (!here) { here = true; tell("here"); }
    if (!stood && word.clock > COME + STAND) { stood = true; tell("stands"); }
    if (word.over || word.lost) { end(); tell(word.over ? "gone" : "lost"); }
  };
  frame = requestAnimationFrame(run);
  return { room: (...size) => word.room(...size), point: (...at) => word.point(...at), leave: (...to) => word.leave(...to), end };
}
