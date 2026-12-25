import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { onlyThese } from "../onlyThese";
import { holdScroll } from "../smoothScroll";
import { loadTerminal, onOpenTerminal } from "../terminal/openTerminal";
import { Over } from "./Veil";

const GatewayTerminal = lazy(loadTerminal);

const CLOSE_FALLBACK_MS = 1000; // only if siteTerminalOut never reports its end

// The main page's terminal as a window over any other page. It lives above the
// routes, so a minimised window survives moving between pages.
export default function SiteTerminal() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [restoreCount, setRestoreCount] = useState(0);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef(null), root = useRef(null);
  const openRef = useRef(false);
  openRef.current = open;

  const finishClose = useCallback(() => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
    setOpen(false);
    setClosing(false);
    setMinimized(false);
  }, []);

  // Every way out (outside click, Esc, the window's own buttons, a link) fades
  // the window and the backdrop together before unmounting.
  const close = useCallback(() => {
    if (closeTimer.current) return;
    setClosing(true);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    closeTimer.current = window.setTimeout(finishClose, still ? 0 : CLOSE_FALLBACK_MS);
  }, [finishClose]);
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useEffect(() => {
    const show = () => {
      if (closeTimer.current) return;
      // The main page has the terminal built in.
      if (document.querySelector(".gateway-page")) return;
      if (openRef.current) setRestoreCount((count) => count + 1);
      else setOpen(true);
    };
    const onKeyDown = (event) => {
      const target = event.target;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if (event.key !== "`" || typing || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      if (document.querySelector(".gateway-page")) return;
      event.preventDefault();
      show();
    };
    const off = onOpenTerminal(show);
    window.addEventListener("keydown", onKeyDown);
    return () => { off(); window.removeEventListener("keydown", onKeyDown); };
  }, []);

  // While it is open only the window and the switch for light and dark can be reached.
  const covering = open && !minimized;
  useEffect(() => {
    if (!covering) return undefined;
    const back = onlyThese(root.current, document.querySelector(".theme-toggle"));
    document.documentElement.classList.add("has-site-terminal");
    holdScroll(true, "terminal");
    return () => {
      back();
      document.documentElement.classList.remove("has-site-terminal");
      holdScroll(false, "terminal");
    };
  }, [covering]);

  // Declared after the effect above so the page is no longer inert by now.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (!open && wasOpen.current) document.querySelector(".site-terminal-trigger")?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  if (!open) return null;
  return <Over><div
    ref={root}
    className={`site-terminal${minimized ? " is-minimised" : ""}${closing ? " is-closing" : ""}`}
    role="dialog"
    aria-modal={covering}
    aria-label="Terminal"
    data-lenis-prevent
    onAnimationEnd={(event) => { if (event.animationName === "siteTerminalOut") finishClose(); }}
    onPointerDown={(event) => { if (covering && (event.target === event.currentTarget || event.target.classList.contains("mg-term"))) close(); }}
    onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented) close(); }}
  >
    <Suspense fallback={null}>
      <GatewayTerminal
        onExit={close}
        onNavigate={(route) => { close(); if (typeof route === "number") navigate(route); else navigate(route, { state: { skipIntro: true } }); }}
        onMinimizedChange={setMinimized}
        restoreCount={restoreCount}
      />
    </Suspense>
  </div></Over>;
}
