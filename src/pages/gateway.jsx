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
import { LENGTH } from "../scene/timeline.js";
import { SPANS, Stage } from "../scene/stage.js";
import { holdScroll, jumpTo } from "../smoothScroll";
import { whenIdle } from "../idle";
import { homeIsIn, homeWaits } from "../intro/playing";
import "./gateway.css";
import "./gatewayRedesign.css";
import "./gatewayScene.css";

const loadTerminal = () => import("../components/GatewayTerminal");
const GatewayTerminal = lazy(loadTerminal);

// Routes taken from src/App.js. Light is the /main directory page.
export const GATEWAY_DESTINATIONS = [
  { id: "light", number: "01", label: "Light", route: "/main", description: "Notes, reflection, and reminders worth returning to." },
  { id: "works", number: "02", label: "My Works", route: "/works/", description: "Projects, docs, certifications, and learning sources." },
  { id: "software", number: "03", label: "Software", route: "/software", description: "A desktop workspace designed around returning." },
  { id: "stats", number: "04", label: "Stats", route: "/stats", description: "A live record of visits and page activity." },
  { id: "about", number: "05", label: "About", route: "/about", description: "A little context behind this space and its maker." },
];

export default function Gateway() {
  useEffect(() => { document.title = "doaor"; }, []);
  // Visual is always the mode on load; the toggle only changes it for the
  // current session.
  const [mode, setMode] = useState("simple");
  // The terminal mounts the first time it is requested and then stays mounted,
  // so switching back and forth keeps its tabs and only cross-fades.
  const [terminalMounted, setTerminalMounted] = useState(false);
  const visualRef = useRef(null);
  const terminalRef = useRef(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });
  const [stage] = useState(() => new Stage());
  const [kind, setKind] = useState(stage.kind);
  const page = useRef(null);
  const places = usePlaces();
  const [asked, setAsked] = useState("simple"); // what the toggle shows, which may be a moment ahead
  const change = useRef(0);
  // The word is dust at first. When somebody has just arrived, the rest of the page waits for it.
  const [word, setWord] = useState(() => (dustFlies() ? "dust" : undefined));
  const [waits] = useState(() => word === "dust" && homeWaits());
  const wordStands = useCallback(() => { homeIsIn(); setWord("stands"); }, []);

  const preloadTerminal = useCallback(() => {
    loadTerminal().catch(() => {});
  }, []);

  // The directory sinks out of the way before the terminal opens.
  const chooseMode = useCallback((next) => {
    window.clearTimeout(change.current);
    setAsked(next);
    if (next === "developer") setTerminalMounted(true);
    const busy = next === "developer" && stage.p > LENGTH - 0.36 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (busy) change.current = window.setTimeout(() => setMode(next), 430); else setMode(next);
  }, [stage]);
  useEffect(() => () => window.clearTimeout(change.current), []);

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
    holdScroll(locked);
    return () => { document.documentElement.classList.remove("is-scene-locked"); holdScroll(false); };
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
    { mark: ".gateway-visit-counters" }, { mark: ".scene-rail", look: ".scene-rail button[aria-current]" }, { mark: ".scene-facts" },
    { mark: ".mg-dock-logos" }, { mark: ".scene-hint", own: true }, { mark: ".directory", look: ".directory[data-here] .directory-inner", own: true }, { mark: ".directory-toggle", own: true },
  ]), [stage]);

  return <main className="gateway-page" data-mode={mode} data-scene={kind} data-word={word} data-rest={waits ? (word === "dust" ? "wait" : "come") : undefined}
    ref={page} style={{ "--span": SPANS[kind] }}>
    {/* One background for both modes: mounted here, never remounted on a switch. */}
    <LivingScene stage={stage} behind={mode === "developer"} />
    {word && <WordOfDust stage={stage} waited={waits} away={asked === "developer"} onStand={wordStands} />}

    <div className="mg-mode" role="group" aria-label="Main page mode">
      <span className="mg-mode-indicator" aria-hidden="true"
        style={{ transform: `translateX(${indicator.left}px)`, width: `${indicator.width}px` }} />
      <button type="button" ref={visualRef} aria-pressed={asked === "simple"} onClick={() => chooseMode("simple")}>Visual</button>
      <button type="button" ref={terminalRef} aria-pressed={asked === "developer"}
        onPointerEnter={preloadTerminal} onFocus={preloadTerminal}
        onClick={() => chooseMode("developer")}>Terminal</button>
    </div>

    <ThemeToggle className="is-gateway" />
    <PrimaryMenu terminal={false} />

    <div className="mg-mode-stage">
      <GatewaySimple active={mode === "simple"} stage={stage} />
      {terminalMounted && <Suspense fallback={null}>
        <GatewayTerminal destinations={GATEWAY_DESTINATIONS} onExit={() => chooseMode("simple")} active={mode === "developer"} />
      </Suspense>}
    </div>

    <SceneGuide stage={stage} places={places} />
    <VisitCounter />

    {/* The way down, and what is at the end of it. */}
    <div className="scene-track" ref={(node) => { stage.track = node; }} />
    <Directory stage={stage} places={places} away={asked === "developer"} />
  </main>;
}
