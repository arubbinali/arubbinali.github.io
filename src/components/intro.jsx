import React, { useCallback, useEffect, useRef, useState } from "react";
import { inks } from "../dust/dust";
import { holdScroll } from "../smoothScroll";
import "./intro.css";

const WORD = "doaor";
const quiet = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const look = () => {
  const { innerWidth: width, innerHeight: height, devicePixelRatio: ratio = 1 } = window;
  return { width, height, ratio, ink: [1, 1, 1], accent: inks(getComputedStyle(document.documentElement).getPropertyValue("--accent") || "#0fe") };
};

// The way into the pages: the word doaor out of dust, see src/intro. Whoever does anything at all
// goes on at once. Where dust cannot be drawn, or nothing is to move, there is the plain word.
//   onLeave   the word goes, and the page may come in
//   onFinish  nothing is left of it
export default function IntroAnimation({ onLeave, onFinish }) {
  const [state, setState] = useState("wait"), [plain, setPlain] = useState(false);
  const air = useRef(null), word = useRef(null), left = useRef(false), now = useRef({}), later = useRef([]);
  now.current = { onLeave, onFinish, plain };

  const finish = useCallback(() => { setState("gone"); now.current.onFinish?.(); }, []);
  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    setState("out");
    // On a locked page the dust becomes the lock.
    const lock = document.querySelector(".lock-gate[data-standing] .lock-room")?.getBoundingClientRect();
    word.current?.leave(...(lock ? [lock.left + lock.width / 2, lock.top + lock.height * 0.56] : []));
    // The page comes in once the letters have come loose.
    later.current.push(window.setTimeout(() => now.current.onLeave?.(), word.current ? (lock ? 380 : 520) : 160));
    if (!word.current) later.current.push(window.setTimeout(finish, 900));
  }, [finish]);

  useEffect(() => {
    const host = air.current;
    let off = false, one = null;
    const without = () => { one?.end(); one = word.current = null; if (!off) setPlain(true); };
    const hear = (news) => {
      if (off) return;
      if (news === "here") setState((was) => (was === "wait" ? "in" : was));
      else if (news === "stands") leave();
      else if (news === "gone") finish();
      else if (left.current) finish(); else without();
    };
    const size = () => one?.room(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1), point = (event) => one?.point(event.clientX, event.clientY);
    if (quiet() || !window.WebGL2RenderingContext) without();
    else import(/* webpackMode: "eager" */ "../intro/start").then(({ start }) => { if (!off) one = word.current = start(host, look(), hear); }).catch(without);
    window.addEventListener("resize", size);
    window.addEventListener("pointermove", point, { passive: true });
    return () => { off = true; window.removeEventListener("resize", size); window.removeEventListener("pointermove", point); one?.end(); host.replaceChildren(); word.current = null; };
  }, [leave, finish]);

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
