import React, { useEffect, useLayoutEffect, useRef } from "react";
import { HeadingOfDust, flies } from "../dust/heading";
import { openAir } from "../dust/letters";
import { afterIntro, introPlays } from "../intro/playing";
import { cardIsUp } from "../scene/card";
import { isLight, onLight } from "../theme/theme";
import "./wordOfDust.css";

export const dustFlies = flies;

// The word doaor in the middle of the main page. Its dust comes in from all over the screen, stands
// as letters and stays: it makes way for the pointer, like every heading of the site. Whoever does
// not want to wait goes on at once.
//   waited   the rest of the page is waiting for it
//   away     something else is in front of it by now
//   onStand  the rest may come in
export default function WordOfDust({ stage, waited, away, onStand }) {
  const host = useRef(null), now = useRef({}), hurry = useRef(() => {});
  useLayoutEffect(() => { now.current = { onStand }; });

  useEffect(() => {
    const timers = [], after = (ms, run) => timers.push(window.setTimeout(run, ms));
    let off = false, stood = false, begun = false, air = null, free = () => {};
    const clear = () => { air?.end(); air = null; };
    const stand = () => { if (stood) return; stood = true; free(); now.current.onStand(); };
    const hear = (news) => {
      if (off) return;
      if (news === "here") free();
      else if (news === "stands") stand();
      else if (news === "lost") { stand(); clear(); }
    };
    const one = new HeadingOfDust(host.current.closest("main").querySelector(".mg-brand"), { own: true, hear });
    const begin = () => {
      if (off || begun || document.hidden) return;
      begun = true;
      document.removeEventListener("visibilitychange", begin);
      cardIsUp().catch(() => {}).then(() => {
        if (off || one.none) { if (!off) stand(); return; }
        if (stood) { one.begun = true; one.word?.stand(); return; }
        air = openAir(host.current);
        one.fly(window.innerWidth, window.innerHeight, clear);
      });
      after(6000, stand);
    };
    const skip = () => { one.word?.ask("hurry", 2.8); stand(); }, leave = () => { skip(); one.home(); };
    hurry.current = leave;
    let led = () => {};
    if (introPlays()) {
      // The dust of the intro becomes this word (HeadingOfDust.follow), and the rest comes in with it.
      stage.first = new Promise((done) => { free = done; });
      cardIsUp().catch(() => {}).then(() => after(500, free));
      after(2400, free);
      led = afterIntro(() => { if (!one.begun) { one.begun = true; one.word?.stand(); } stand(); });
    } else if (!flies()) { one.begun = true; one.word?.stand(); stand(); }
    else {
      // Both begin with a lot to prepare. The word goes first, or nothing would be seen for longer.
      stage.first = new Promise((done) => { free = done; });
      after(2400, free);
      document.addEventListener("visibilitychange", begin);
      begin();
    }
    const ways = waited ? ["pointerdown", "keydown", "wheel", "touchmove"] : [], fit = () => air?.fit();
    ways.forEach((name) => window.addEventListener(name, skip, { capture: true, passive: true }));
    window.addEventListener("resize", fit);
    // Light and dark turn everything, and the air is over all of it.
    const same = onLight(leave);
    return () => {
      off = true;
      timers.forEach((timer) => window.clearTimeout(timer));
      ways.forEach((name) => window.removeEventListener(name, skip, { capture: true }));
      document.removeEventListener("visibilitychange", begin);
      window.removeEventListener("resize", fit);
      led(); same(); one.end(); clear();
    };
  }, [stage, waited]);

  useEffect(() => { if (away) hurry.current(); }, [away]);
  return <div className="word-of-dust" ref={host} data-tone={isLight() ? "paper" : "dark"} aria-hidden="true" />;
}
