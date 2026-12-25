import React, { useEffect, useLayoutEffect, useRef } from "react";
import { inks } from "../dust/dust";
import { HIGH, WIDE } from "../intro/letters";
import { cardIsUp } from "../scene/card";
import { isLight, onLight } from "../theme/theme";
import "./wordOfDust.css";

export const dustFlies = () => Boolean(window.WebGL2RenderingContext) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Where the word is on the page: its middle, and the size of its type. A mark without any height
// tells which line the letters stand on.
function placeOf(heading) {
  const text = document.createRange(), mark = document.createElement("i"), size = parseFloat(window.getComputedStyle(heading).fontSize);
  text.selectNodeContents(heading);
  const { left } = text.getBoundingClientRect();
  mark.style.display = "inline-block";
  heading.append(mark);
  const line = mark.getBoundingClientRect().bottom;
  mark.remove();
  return [left + (size * WIDE) / 2, line - size * HIGH, size];
}

// The word doaor of the main page comes together out of dust that flies in from every side, drawn
// by src/intro. It lands on the very letters of the page; a light goes through it, and they are
// there where it has been. Whoever does not want to wait goes on at once.
//   waited   the rest of the page is waiting for it
//   away     something else is in front of it by now
//   onStand  the letters are to be seen from here on
export default function WordOfDust({ stage, waited, away, onStand }) {
  const host = useRef(null), now = useRef({}), hurry = useRef(() => {});
  useLayoutEffect(() => { now.current = { onStand }; });

  useEffect(() => {
    const air = host.current, heading = air.closest("main").querySelector(".mg-brand"), timers = [];
    let off = false, one = null, stood = false, here = false, free = () => {};
    const after = (ms, run) => timers.push(window.setTimeout(run, ms));
    const room = () => [window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, placeOf(heading)];
    const clear = () => { one?.end(); one = null; air.replaceChildren(); };
    const stand = (short) => {
      if (stood) return;
      stood = true;
      free();
      one?.settle();
      if (short) { air.dataset.cut = ""; after(460, clear); }
      now.current.onStand();
    };
    const hear = (news) => {
      if (off) return;
      if (news === "here") { here = true; free(); }
      else if (news === "stands") stand(false);
      else { stand(true); clear(); }
    };
    const size = () => { if (!stood) one?.room(...room()); };
    const point = (event) => one?.point(event.clientX, event.clientY);
    const begin = () => {
      if (off || stood || document.hidden) return;
      document.removeEventListener("visibilitychange", begin);
      Promise.all([import(/* webpackMode: "eager" */ "../intro/start"), cardIsUp()]).then(([{ start }]) => {
        if (off || stood) return;
        const [width, height, ratio, at] = room(), css = window.getComputedStyle(air), ink = (name) => inks(css.getPropertyValue(name));
        one = start(air, { width, height, ratio, at, ink: ink("--tone-ink"), accent: ink("--tone-accent") }, hear);
      }).catch(() => stand(true));
      document.fonts?.ready.then(size); // the letters may just have become others
      after(2900, () => { if (!here) stand(true); });
      after(6000, () => stand(true));
    };
    hurry.current = () => stand(true);
    // Both begin with a lot to prepare. The word goes first, or nothing would be seen for longer.
    stage.first = new Promise((done) => { free = done; });
    after(2400, free);
    document.addEventListener("visibilitychange", begin);
    begin();

    const skip = () => stand(true), ways = waited ? ["pointerdown", "keydown", "wheel", "touchmove"] : [];
    ways.forEach((name) => window.addEventListener(name, skip, { capture: true, passive: true }));
    window.addEventListener("resize", size);
    window.addEventListener("pointermove", point, { passive: true });
    // The letters leave with the scroll, and light and dark turn everything.
    const still = stage.watch(() => { if (!stood && stage.p > 0.03) skip(); }), same = onLight(skip);
    return () => {
      off = true;
      timers.forEach((timer) => window.clearTimeout(timer));
      ways.forEach((name) => window.removeEventListener(name, skip, { capture: true }));
      document.removeEventListener("visibilitychange", begin);
      window.removeEventListener("resize", size);
      window.removeEventListener("pointermove", point);
      still(); same(); clear();
      delete air.dataset.cut;
    };
  }, [stage, waited]);

  useEffect(() => { if (away) hurry.current(); }, [away]);
  return <div className="word-of-dust" ref={host} data-tone={isLight() ? "paper" : "dark"} aria-hidden="true" />;
}
