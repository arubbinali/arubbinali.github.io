import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import PrimaryMenu from "../components/PrimaryMenu";
import VisitCounter from "../components/VisitCounter";
import GatewaySimple from "../components/GatewaySimple";
import LivingScene from "../components/LivingScene";
import WordOfDust, { dustFlies } from "../components/WordOfDust";
import SceneGuide from "../components/SceneGuide";
import Directory, { usePlaces } from "../components/Directory";
import ThemeToggle from "../theme/ThemeToggle";
import { onLight, isLight } from "../theme/theme";
import { SPANS, Stage } from "../scene/stage.js";
import { holdScroll, jumpTo } from "../smoothScroll";
import { whenIdle } from "../idle";
import { introPlays } from "../intro/playing";
import "./gateway.css";
import "./gatewayRedesign.css";
import "./gatewayScene.css";

const loadTerminal = () => import("../components/GatewayTerminal");
const GatewayTerminal = lazy(loadTerminal);
const OF_TERMINAL = ".mg-terminal, .mg-term-dock, .theme-toggle, .tm-finder, .veil, .lock-gate, .primary-menu[data-open]"; // what is not beside the terminal

export default function Gateway() {
  useEffect(() => { document.title = "doaor"; }, []);
  // Visual is always the mode on load; the toggle only changes it for the
  // current session.
  const [mode, setMode] = useState("simple");
  // The terminal mounts the first time it is requested. Once it has been closed a new one takes
  // its place, out of sight, so it always opens fresh and at once.
  const [terminalMounted, setTerminalMounted] = useState(false);
  const [visit, setVisit] = useState(0);
  const visualRef = useRef(null);
  const terminalRef = useRef(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });
  const [stage] = useState(() => new Stage());
  const [kind, setKind] = useState(stage.kind);
  const page = useRef(null);
  const places = usePlaces();
  const [asked, setAsked] = useState("simple"); // what the toggle shows, which may be a moment ahead
  const change = useRef(0);
  // The word is dust that comes in at first, unless somebody asked their device for less motion. When
  // somebody has just arrived, the rest of the page waits for it.
  const [word, setWord] = useState(() => (dustFlies() ? "dust" : "stands"));
  const [waits] = useState(() => word === "dust" && introPlays());
  const wordStands = useCallback(() => { setWord("stands"); }, []);

  const preloadTerminal = useCallback(() => {
    loadTerminal().catch(() => {});
  }, []);

  // The directory sinks out of the way before the terminal opens.
  const chooseMode = useCallback((next) => {
    window.clearTimeout(change.current);
    setAsked(next);
    if (next === "developer") setTerminalMounted(true);
    const busy = next === "developer" && stage.landed && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (busy) change.current = window.setTimeout(() => setMode(next), 430); else setMode(next);
  }, [stage]);
  useEffect(() => () => window.clearTimeout(change.current), []);
  const opened = useRef(false);
  useEffect(() => {
    if (mode === "developer") { opened.current = true; return undefined; }
    if (!opened.current) return undefined;
    const later = window.setTimeout(() => { opened.current = false; setVisit((now) => now + 1); }, 700);
    return () => window.clearTimeout(later);
  }, [mode]);

  // The chunk is fetched while the pointer rests on the toggle, or once the scene is up,
  // so the first switch already has the terminal ready.
  useEffect(() => whenIdle(preloadTerminal, 3000), [preloadTerminal]);

  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== "`") return;
      event.preventDefault();
      chooseMode(asked === "developer" ? "simple" : "developer");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [asked, chooseMode]);

  // With the terminal open, a click anywhere else on the page closes it. Only light and dark can
  // still be switched. What began in the window, like marking some text, is not such a click.
  useEffect(() => {
    if (asked !== "developer") return undefined;
    const beside = ({ target }) => Boolean(page.current?.querySelector(".mg-term:not(.is-inactive, .is-minimised)")) && !target.closest?.(OF_TERMINAL) && !terminalRef.current?.contains(target);
    let began = false;
    const down = (event) => { began = beside(event); }, click = (event) => { if (began && beside(event)) chooseMode("simple"); began = false; };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("click", click, true);
    return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("click", click, true); };
  }, [asked, chooseMode]);
  // Its button in the header opens it and closes it again, and brings it back when it is minimised.
  const [restored, setRestored] = useState(0);
  const pressTerminal = () => {
    if (asked === "developer" && page.current.querySelector(".mg-term.is-minimised")) setRestored((now) => now + 1);
    else chooseMode(asked === "developer" ? "simple" : "developer");
  };

  // The sliding indicator tracks the pressed label.
  useLayoutEffect(() => {
    const node = asked === "simple" ? visualRef.current : terminalRef.current;
    if (!node) return undefined;
    const sync = () => setIndicator({ left: node.offsetLeft, width: node.offsetWidth });
    sync();
    const frame = window.requestAnimationFrame(sync);
    document.fonts?.ready.then(sync); // the label is wider once its font is there
    window.addEventListener("resize", sync);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", sync);
    };
  }, [asked]);

  // The page behind the terminal stays where it was.
  useEffect(() => {
    const locked = mode === "developer";
    document.documentElement.classList.toggle("is-scene-locked", locked);
    holdScroll(locked, "terminal");
    return () => { document.documentElement.classList.remove("is-scene-locked"); holdScroll(false, "terminal"); };
  }, [mode]);

  // The page always opens on Home, also after a reload, and when you come back to it.
  useLayoutEffect(() => {
    const { scrollRestoration } = window.history;
    const back = (event) => { if (event.persisted) stage.restart(); };
    window.history.scrollRestoration = "manual";
    stage.restart();
    window.addEventListener("pageshow", back);
    return () => {
      window.removeEventListener("pageshow", back);
      window.history.scrollRestoration = scrollRestoration;
      jumpTo(0); // and the next page starts at its top
    };
  }, [stage]);

  useLayoutEffect(() => {
    if (stage.light !== isLight()) stage.setLight(isLight());
    return onLight(() => stage.setLight(isLight()));
  }, [stage]);

  useEffect(() => { stage.onKind = setKind; setKind(stage.kind); return () => { stage.onKind = () => {}; }; }, [stage]);

  useEffect(() => stage.tint(page.current, [
    { mark: ".mg-mode" }, { mark: ".theme-toggle" }, { mark: ".primary-menu", look: ".primary-menu .sm-toggle" }, { mark: ".mg-brand-wrap" }, { mark: ".mg-dock-cta", solid: true },
    { mark: ".gateway-visit-counters" }, { mark: ".scene-rail", look: ".scene-rail button[aria-current]" },
    { mark: ".mg-dock-logos", solid: true }, { mark: ".scene-hint", own: true }, { mark: ".directory", look: ".directory[data-here] .directory-inner", own: true }, { mark: ".directory-toggle", own: true },
  ]), [stage]);

  return <main className="gateway-page" data-mode={mode} data-scene={kind} data-word={word} data-rest={waits ? (word === "dust" ? "wait" : "come") : undefined}
    ref={page} style={{ "--span": SPANS[kind] }}>
    {/* The way down to the directory. It comes first: the scene watches how long it is. */}
    <div className="scene-track" ref={(node) => { stage.track = node; }} />
    {/* One background for both modes: mounted here, never remounted on a switch. */}
    <LivingScene stage={stage} behind={mode === "developer"} />
    <WordOfDust stage={stage} waited={waits} away={asked === "developer"} onStand={wordStands} />

    <div className="mg-mode" role="group" aria-label="Main page mode">
      <span className="mg-mode-indicator" aria-hidden="true"
        style={{ transform: `translateX(${indicator.left}px)`, width: `${indicator.width}px` }} />
      <button type="button" ref={visualRef} aria-pressed={asked === "simple"} onClick={() => chooseMode("simple")}>Visual</button>
      <button type="button" ref={terminalRef} aria-pressed={asked === "developer"}
        onPointerEnter={preloadTerminal} onFocus={preloadTerminal}
        onClick={pressTerminal}>Terminal</button>
    </div>

    <ThemeToggle className="is-gateway" />
    <PrimaryMenu terminal={false} />

    <div className="mg-mode-stage">
      <GatewaySimple active={mode === "simple"} stage={stage} />
      {terminalMounted && <Suspense fallback={null}>
        <GatewayTerminal key={visit} onExit={() => chooseMode("simple")} active={mode === "developer"} restoreCount={restored} />
      </Suspense>}
    </div>

    <SceneGuide stage={stage} />
    <VisitCounter />

    <Directory stage={stage} places={places} away={asked === "developer"} />
  </main>;
}
