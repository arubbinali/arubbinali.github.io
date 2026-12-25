import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import PrimaryMenu from "../components/PrimaryMenu";
import VisitCounter from "../components/VisitCounter";
import GatewaySimple from "../components/GatewaySimple";
import LivingScene from "../components/LivingScene";
import SceneGuide from "../components/SceneGuide";
import StarMap, { usePlaces } from "../components/StarMap";
import { SCREENS, Stage } from "../scene/stage.js";
import { holdScroll, jumpTo } from "../smoothScroll";
import { whenIdle } from "../idle";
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
  const [visiting, setVisiting] = useState(null); // a "star" of the galaxy, or their "list"
  const arrived = useNavigationType(), visit = useLocation().key;

  const preloadTerminal = useCallback(() => {
    loadTerminal().catch(() => {});
  }, []);

  const chooseMode = useCallback((next) => {
    setMode(next);
    if (next === "developer") setTerminalMounted(true);
  }, []);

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
      setMode((current) => {
        const next = current === "developer" ? "simple" : "developer";
        if (next === "developer") setTerminalMounted(true);
        return next;
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // The sliding indicator tracks the pressed label.
  useLayoutEffect(() => {
    const node = mode === "simple" ? visualRef.current : terminalRef.current;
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
  }, [mode]);

  // The page behind the terminal stays where it was.
  useEffect(() => {
    const locked = mode === "developer";
    document.documentElement.classList.toggle("is-scene-locked", locked);
    holdScroll(locked);
    return () => { document.documentElement.classList.remove("is-scene-locked"); holdScroll(false); };
  }, [mode]);

  // Leaving: the next page starts at its top. Coming back: the scene is where you left it.
  useLayoutEffect(() => {
    if (arrived === "POP") {
      try {
        const [key, at] = JSON.parse(sessionStorage.getItem("doaor-scene-place")) || [];
        if (key === visit) jumpTo(stage.scrollTop(at));
      } catch { /* Storage may be disabled. */ }
    }
    return () => {
      try { sessionStorage.setItem("doaor-scene-place", JSON.stringify([visit, stage.scrolled()])); } catch { /* Storage may be disabled. */ }
      jumpTo(0);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { stage.onKind = setKind; setKind(stage.kind); return () => { stage.onKind = () => {}; }; }, [stage]);

  useEffect(() => stage.tint(page.current, [
    { mark: ".mg-mode" }, { mark: ".primary-menu", look: ".primary-menu .sm-toggle" }, { mark: ".mg-brand-wrap" }, { mark: ".mg-dock-cta", solid: true },
    { mark: ".gateway-visit-counters" }, { mark: ".scene-rail", look: ".scene-rail button[aria-current]" }, { mark: ".scene-facts" }, { mark: ".star-list-toggle" },
  ]), [stage]);

  return <main className="gateway-page" data-mode={mode} data-scene={kind} data-visiting={visiting || undefined} ref={page} style={{ "--screens": SCREENS[kind] }}>
    {/* One background for both modes: mounted here, never remounted on a switch. */}
    <LivingScene stage={stage} paused={mode === "developer"} />

    <div className="mg-mode" role="group" aria-label="Main page mode">
      <span className="mg-mode-indicator" aria-hidden="true"
        style={{ transform: `translateX(${indicator.left}px)`, width: `${indicator.width}px` }} />
      <button type="button" ref={visualRef} aria-pressed={mode === "simple"} onClick={() => chooseMode("simple")}>Visual</button>
      <button type="button" ref={terminalRef} aria-pressed={mode === "developer"}
        onPointerEnter={preloadTerminal} onFocus={preloadTerminal}
        onClick={() => chooseMode("developer")}>Terminal</button>
    </div>

    <PrimaryMenu terminal={false} />

    <div className="mg-mode-stage">
      <GatewaySimple active={mode === "simple"} stage={stage} />
      {terminalMounted && <Suspense fallback={null}>
        <GatewayTerminal destinations={GATEWAY_DESTINATIONS} onExit={() => chooseMode("simple")} active={mode === "developer"} />
      </Suspense>}
    </div>

    <StarMap stage={stage} places={places} onVisit={setVisiting} flat={kind === "flat"} />
    <SceneGuide stage={stage} />
    <VisitCounter stage={stage} still={kind === "still"} />
  </main>;
}
