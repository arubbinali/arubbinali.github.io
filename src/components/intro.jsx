import React, { useCallback, useEffect, useRef, useState } from "react";
import { doaorOf } from "../dust/grains";
import { landing } from "../dust/heading";
import { Word, dustDraws, openAir } from "../dust/letters";
import { cardIsUp } from "../scene/card";
import { holdScroll } from "../smoothScroll";
import "./intro.css";

const WORD = "doaor";
const quiet = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
// The word in the middle of the screen: how large, and where its upper left corner is.
function place() {
  const { innerWidth: wide, innerHeight: high } = window, size = Math.min(wide * 0.27, high * 0.3, 74 + wide * 0.1), { width, height } = doaorOf(size);
  return { size, at: [(wide - width) / 2, (high - height) * 0.485] };
}

// The way into the pages: dust comes in from everywhere and stands as the word doaor, in the type
// of all headings. Then it goes on and becomes the heading of the page. Whoever does anything at all
// goes on at once. Where dust cannot be drawn there is the plain word.
//   onLeave   the word goes, and the page may come in
//   onFinish  nothing is left of it
export default function IntroAnimation({ onLeave, onFinish }) {
  const [state, setState] = useState("wait"), [plain, setPlain] = useState(false);
  const air = useRef(null), dust = useRef(null), left = useRef(false), now = useRef({}), later = useRef([]);
  now.current = { onLeave, onFinish };
  const after = (ms, run) => { later.current.push(window.setTimeout(run, ms)); };

  const finish = useCallback(() => { dust.current?.sky.end(); setState("gone"); now.current.onFinish?.(); }, []);
  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    setState("out");
    const one = dust.current, there = one && landing();
    if (one) one.lands = Boolean(there);
    if (there) there.follow(one.word, one.at, window.innerWidth, window.innerHeight, finish);
    else one?.word.scatter([window.innerWidth, window.innerHeight]);
    // The page comes in once the letters have come loose.
    after(one ? 260 : 160, () => now.current.onLeave?.());
    after(one ? 3600 : 900, finish);
  }, [finish]);
  // Once it has stood for a moment. If the page is not there yet, it stands until that is.
  const go = useCallback((tries = 0) => {
    if (left.current) return;
    if (landing() || (tries > 4 && document.querySelector(".route-stage main, .lock-gate")) || tries > 24) leave(); else after(110, () => go(tries + 1));
  }, [leave]);

  useEffect(() => {
    if (!dustDraws()) { setPlain(true); return undefined; }
    const host = air.current, sky = openAir(host), one = dust.current = { ...place(), sky, word: null }, still = quiet();
    const hear = (news) => {
      if (news === "here") { setState((was) => (was === "wait" ? "in" : was)); after(still ? 1100 : 2050, go); }
      else if (news === "gone") { if (!one.lands) finish(); }
      else if (news === "lost") { dust.current = null; if (left.current) finish(); else setPlain(true); }
    };
    one.word = new Word(null, hear);
    one.word.lay(doaorOf(one.size), null);
    // On the main page the graphics card has something to prepare first, which stops everything.
    let off = false;
    Promise.resolve(window.location.pathname === "/" ? cardIsUp() : null).catch(() => {}).then(() => {
      if (off || left.current) return;
      if (still) one.word.stand(one.at); else one.word.gather([window.innerWidth, window.innerHeight], one.at);
    });
    const size = () => {
      sky.fit();
      if (left.current) return;
      Object.assign(one, place());
      one.word.lay(doaorOf(one.size), null);
      one.word.stand(one.at);
    };
    const point = (event) => { if (!left.current && !still && event.pointerType !== "touch") one.word.ask("point", [event.clientX - one.at[0], event.clientY - one.at[1]]); };
    window.addEventListener("resize", size);
    window.addEventListener("pointermove", point, { passive: true });
    return () => { off = true; window.removeEventListener("resize", size); window.removeEventListener("pointermove", point); one.word.drop(); sky.end(); dust.current = null; };
  }, [finish, go]);

  // The plain word takes less time. And nothing may ever keep the page back for good.
  useEffect(() => {
    if (plain) setState((was) => (was === "wait" ? "in" : was));
    const timer = window.setTimeout(leave, plain ? (quiet() ? 1000 : 1900) : 6500);
    return () => window.clearTimeout(timer);
  }, [plain, leave]);

  useEffect(() => {
    holdScroll(true, "intro");
    const ways = ["pointerdown", "keydown", "wheel", "touchmove"];
    ways.forEach((name) => window.addEventListener(name, leave, { capture: true, passive: true }));
    return () => { holdScroll(false, "intro"); ways.forEach((name) => window.removeEventListener(name, leave, { capture: true })); };
  }, [leave]);
  useEffect(() => { if (state === "out") holdScroll(false, "intro"); }, [state]);
  useEffect(() => { const waits = later.current; return () => { waits.forEach((one) => window.clearTimeout(one)); if (left.current) now.current.onLeave?.(); }; }, []);

  return <div className="intro-container" data-state={state} data-plain={plain || undefined}>
    <div className="intro-dust" ref={air} aria-hidden="true" />
    <div className="intro-text" role="img" aria-label={WORD}>{[...WORD].map((letter, i) => <span key={`${letter}-${i}`} style={{ "--i": i }}>{letter}</span>)}</div>
  </div>;
}
