import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiArrowRight } from "react-icons/fi";
import { useLocation, useNavigate } from "react-router-dom";
import { lockName, lockOf } from "../data/locks.mjs";
import { inks } from "../dust/dust";
import { afterIntro, introPlays } from "../intro/playing";
import { onlyThese } from "../onlyThese";
import { prefetchRoute } from "../routePrefetch";
import { holdScroll, jumpTo } from "../smoothScroll";
import { onLight } from "../theme/theme";
import ThemeToggle from "../theme/ThemeToggle";
import Lock from "./Lock";
import { openWith, stopAsking, tryWord, useLocks } from "./locks";
import { Padlock, prepareLock } from "./padlock";
import "../components/veil.css";
import "./lockGate.css";

const quiet = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const touch = () => window.matchMedia("(pointer: coarse)").matches;
const LONGEST = 40;

// What stands in front of the locked pages. Whoever presses a link to one gets asked over the page
// they are on, and whoever comes by its address finds it standing where the page would be.
export default function LockGate() {
  const path = useLocation().pathname, { open, asked } = useLocks();
  const standing = !open && lockOf(path);
  const [shown, setShown] = useState(null); // stays until it has left the screen
  useEffect(() => (open ? undefined : prepareLock()), [open]);

  useLayoutEffect(() => {
    if (standing) { stopAsking(); setShown((now) => (now?.standing && !now.done ? { ...now, id: standing, route: path } : { key: Date.now(), standing: true, id: standing, route: path, from: null })); }
    else if (asked && !open) setShown({ key: Date.now(), standing: false, ...asked });
    // Another tab has opened it, or the address has changed meanwhile.
    else setShown((now) => (now && !now.done ? null : now));
  }, [standing, asked, open, path]);

  if (!shown) return null;
  const { id, route, from } = shown;
  return <Gate key={shown.key} id={id} route={route} from={from} standing={shown.standing} onDone={() => setShown((now) => (now ? { ...now, done: true } : now))} onGone={() => { stopAsking(); setShown((now) => (now?.key === shown.key ? null : now)); }} />;
}

function Gate({ id, route, from, standing, onDone, onGone }) {
  const navigate = useNavigate(), names = useId();
  const [word, setWord] = useState(""), [mark, setMark] = useState([0, 0]), [state, setState] = useState("in");
  const [note, setNote] = useState(""), [lost, setLost] = useState([]), [plain, setPlain] = useState(false);
  const root = useRef(null), air = useRef(null), room = useRef(null), field = useRef(null), dots = useRef(null), lock = useRef(null);
  const now = useRef({}), later = useRef([]);
  now.current = { state, word, route, standing, onDone, onGone, navigate };
  const after = (ms, run) => { later.current.push(window.setTimeout(run, ms)); };

  // The dust. The veil comes first, so that the page answers at once, and this right after it.
  useEffect(() => {
    const still = quiet(), led = introPlays(), html = document.documentElement, paint = {}, sheet = document.createElement("canvas");
    let one = null, frame = 0, last = 0, slow = 0, lost = false;
    const without = (error) => { lost = true; setPlain(true); sheet.remove(); window.clearInterval(slow); if (error && process.env.NODE_ENV !== "production") console.warn(error); };
    const colors = () => { const look = getComputedStyle(root.current); paint.ink = inks(look.getPropertyValue("--gate-ink") || "#fff"); paint.accent = inks(look.getPropertyValue("--gate-accent") || "#0fe"); };
    const place = () => {
      const box = room.current?.getBoundingClientRect();
      if (!one || !box) return;
      one.dust.room(window.innerWidth, window.innerHeight);
      one.place(box.left + box.width / 2, box.top + box.height / 2, box.height);
    };
    // While light and dark change into each other there are no colours.
    const picture = () => { try { one.draw(paint.ink, html.hasAttribute("data-inked") ? paint.ink : paint.accent); if (one.dust.lost) without(); } catch (error) { without(error); } };
    const run = (time) => {
      const gone = Math.min(0.05, Math.max(0, time - last) / 1000);
      last = time;
      if (one.dust.ready) { one.step(gone); picture(); }
      if (!lost) frame = window.requestAnimationFrame(run);
    };
    const make = () => {
      try { one = lock.current = new Padlock(sheet, still); } catch (error) { without(error); return; }
      air.current.append(sheet);
      place(); colors();
      if (from) one.comeFrom(from.x, from.y); else if (led) one.comeFrom(one.x, one.y + one.unit * 0.1);
      // Behind the word that leads into the site it is only made ready.
      if (introPlays()) warm();
      off0 = afterIntro(() => {
        window.cancelAnimationFrame(frame);
        if (still) { picture(); slow = window.setInterval(picture, 120); } else { last = performance.now(); frame = window.requestAnimationFrame(run); }
      });
    };
    const warm = () => { if (one.dust.ready) picture(); else frame = window.requestAnimationFrame(warm); };
    let off0 = () => {};
    frame = window.requestAnimationFrame(() => { frame = window.requestAnimationFrame(make); });
    const seen = new ResizeObserver(place), point = (event) => one?.point(event.clientX, event.clientY);
    seen.observe(room.current); seen.observe(root.current);
    window.addEventListener("pointermove", point, { passive: true });
    const moved = window.visualViewport, off = onLight(() => { colors(); if (one && !lost) picture(); });
    moved?.addEventListener("resize", place); moved?.addEventListener("scroll", place);
    return () => {
      off0(); off(); seen.disconnect(); window.removeEventListener("pointermove", point); moved?.removeEventListener("resize", place); moved?.removeEventListener("scroll", place);
      window.cancelAnimationFrame(frame); window.clearInterval(slow); lock.current = null; one?.free(); sheet.remove();
    };
  }, [from]);

  // It comes in, and has the keyboard. Standing in the place of a page it leaves the header alone.
  useEffect(() => {
    const waits = later.current, before = document.activeElement;
    let frame = 0;
    const off = afterIntro(() => {
      frame = window.requestAnimationFrame(() => setState((was) => (was === "in" ? "wait" : was)));
      if (!standing || !touch()) field.current?.focus({ preventScroll: true });
    });
    let free = () => {};
    if (!standing) { free = onlyThese(root.current); holdScroll(true); document.documentElement.classList.add("has-lock-gate"); }
    return () => {
      off(); window.cancelAnimationFrame(frame); waits.forEach((one) => window.clearTimeout(one)); free();
      if (!standing) { if (!document.documentElement.classList.contains("is-scene-locked")) holdScroll(false); document.documentElement.classList.remove("has-lock-gate"); }
      if (before?.isConnected && before !== document.body && !document.activeElement?.closest?.("a, button, input")) before.focus({ preventScroll: true });
    };
  }, [standing]);

  // On a phone the keyboard takes half of the screen: the lock stays in the middle of the rest.
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return undefined;
    const fit = () => { root.current?.style.setProperty("--seen", `${view.height}px`); root.current?.style.setProperty("--above", `${view.offsetTop}px`); };
    fit();
    view.addEventListener("resize", fit); view.addEventListener("scroll", fit);
    return () => { view.removeEventListener("resize", fit); view.removeEventListener("scroll", fit); };
  }, []);

  const close = useCallback(() => {
    const { state: at, standing: there, navigate: go, onGone: end } = now.current;
    if (at === "right" || at === "out") return;
    if (there) { go("/", { state: { skipIntro: true } }); return; }
    setState("out");
    lock.current?.dismiss();
    after(quiet() ? 160 : 620, end);
  }, []);

  useEffect(() => {
    const keys = (event) => {
      if (event.key === "Escape" && !now.current.standing) { event.preventDefault(); event.stopPropagation(); close(); return; }
      // Whatever is typed is meant for the password, unless something else is open or asks for it.
      if (!/^[\p{L}\p{N}]$/u.test(event.key) || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.("input, textarea, select, [contenteditable], .site-terminal")) return;
      if (document.querySelector('.sm-toggle[aria-expanded="true"]') && now.current.standing) return;
      field.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", keys, true);
    return () => window.removeEventListener("keydown", keys, true);
  }, [close]);

  const type = (event) => {
    if (state === "right" || state === "out") return;
    const next = event.target.value;
    if (next !== word) lock.current?.press();
    setWord(next); setNote(""); setMark([event.target.selectionStart ?? next.length, event.target.selectionEnd ?? next.length]);
    if (state === "wrong") setState("wait");
  };
  const look = (event) => setMark([event.target.selectionStart ?? 0, event.target.selectionEnd ?? 0]);

  // The letters go into the keyhole one after the other, and the lock gives way.
  const turn = (made) => {
    const { standing: there, route: goal } = now.current, still = quiet();
    setState("right"); setNote("Unlocked."); prefetchRoute(goal, true);
    const hole = room.current.getBoundingClientRect(), all = [...dots.current.querySelectorAll("i")], step = Math.min(34, 260 / all.length);
    if (!still) all.forEach((dot, i) => {
      const box = dot.getBoundingClientRect(), x = hole.left + hole.width / 2 - box.left - box.width / 2, y = hole.top + hole.height * 0.645 - box.top - box.height / 2;
      dot.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${x * 0.45 + (i % 2 ? 26 : -26)}px, ${y * 0.52}px) scale(.9)`, opacity: 1, offset: 0.55 }, { transform: `translate(${x}px, ${y}px) scale(.35)`, opacity: 0 }], { duration: 430, delay: i * step, easing: "cubic-bezier(.45, 0, .4, 1)", fill: "both" });
      after(i * step + 390, () => lock.current?.press());
    });
    const there0 = still ? 60 : all.length * step + 400;
    after(there0, () => lock.current?.light());
    after(there0 + (still ? 0 : 170), () => lock.current?.spring());
    after(there0 + (still ? 60 : 560), () => {
      now.current.onDone();
      openWith(made);
      setState("out");
      lock.current?.leave();
      if (!there) { if (!goal.includes("#")) jumpTo(0); now.current.navigate(goal, { state: { skipIntro: true } }); }
      after(still ? 200 : 1180, now.current.onGone);
    });
  };
  const submit = (event) => {
    event.preventDefault();
    if (state === "right" || state === "out") return;
    if (!word.trim()) { field.current?.focus({ preventScroll: true }); setNote("Type the password first."); lock.current?.wrong(); return; }
    const made = tryWord(word);
    if (made) { turn(made); return; }
    // The letters fall off, and it can be tried again at once.
    const box = dots.current.getBoundingClientRect();
    setLost([...dots.current.querySelectorAll("i")].map((dot, i) => { const at = dot.getBoundingClientRect(); return { key: `${Date.now()}-${i}`, x: at.left - box.left, y: at.top - box.top, dx: (Math.random() - 0.5) * 70, turn: Math.random() * 90, wait: Math.random() * 90 }; }));
    setWord(""); setMark([0, 0]); setState("wrong"); setNote("That is not it. Try again.");
    lock.current?.wrong();
    field.current?.focus({ preventScroll: true });
    after(900, () => setLost([]));
  };

  const name = lockName(id), many = Math.min(word.length, LONGEST);
  return createPortal(<div className="lock-gate" ref={root} data-state={state} data-standing={standing || undefined} data-lenis-prevent>
    {!standing && <div className="veil" data-on={state === "wait" || state === "wrong" || state === "right" || undefined} onPointerDown={close} />}
    <div className="lock-dust" ref={air} aria-hidden="true" />
    {/* Everything else is out of reach, but light and dark can still be switched. */}
    {!standing && <ThemeToggle className={document.querySelector(".gateway-page") ? "is-gateway" : "is-site"} />}
    <form className="lock-form" onSubmit={submit} autoComplete="off" noValidate role="dialog" aria-modal={!standing || undefined} aria-labelledby={`${names}name`} aria-describedby={`${names}text`}>
      <div className="lock-room" ref={room} aria-hidden="true">{plain && <Lock open={state === "right" || (state === "out" && Boolean(note))} />}</div>
      <h2 id={`${names}name`} style={{ "--i": 0 }}><span key={id}>{name}</span></h2>
      <p id={`${names}text`} style={{ "--i": 1 }}>This page is locked. Enter the password.</p>
      <div className="lock-field" style={{ "--i": 2 }}>
        <input ref={field} type="password" value={word} maxLength={64} aria-label="Password" aria-invalid={state === "wrong" || undefined} autoComplete="one-time-code" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" data-1p-ignore="" data-lpignore="true" data-bwignore="" onChange={type} onSelect={look} />
        <span className="lock-letters" ref={dots} aria-hidden="true">
          {!many && <em>Password</em>}
          {Array.from({ length: many }, (_, i) => <i key={i} data-marked={(i >= mark[0] && i < mark[1]) || undefined} />)}
          <b style={{ "--at": Math.min(mark[1], LONGEST) }} />
          {lost.map((dot) => <s key={dot.key} style={{ left: dot.x, top: dot.y, "--dx": `${dot.dx}px`, "--turn": `${dot.turn}deg`, animationDelay: `${dot.wait}ms` }} />)}
        </span>
        <button className="pill" type="submit" data-ready={word ? "" : undefined}>Open<FiArrowRight aria-hidden="true" /></button>
      </div>
      <p className="lock-note" role="status" data-state={state}><span key={note}>{note}</span></p>
      <button type="button" className="lock-back" style={{ "--i": 3 }} onClick={close}>{standing ? "Back to Home" : "Not now"}</button>
    </form>
  </div>, document.body);
}
