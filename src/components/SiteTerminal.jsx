import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { GATEWAY_DESTINATIONS } from "../pages/gateway";
import { loadTerminal, onOpenTerminal } from "../terminal/openTerminal";

const GatewayTerminal = lazy(loadTerminal);

// The main page's terminal as a window over any other page. It lives above the
// routes, so a minimised window survives moving between pages.
export default function SiteTerminal() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [restoreCount, setRestoreCount] = useState(0);
  const openRef = useRef(false);
  openRef.current = open;

  const close = useCallback(() => {
    setOpen(false);
    setMinimized(false);
    window.requestAnimationFrame(() => document.querySelector(".site-terminal-trigger")?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    const show = () => {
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

  const covering = open && !minimized;
  useEffect(() => {
    if (!covering) return undefined;
    const root = document.getElementById("root");
    document.documentElement.classList.add("has-site-terminal");
    if (root) root.inert = true;
    return () => {
      document.documentElement.classList.remove("has-site-terminal");
      if (root) root.inert = false;
    };
  }, [covering]);

  if (!open) return null;
  return createPortal(<div
    className={`site-terminal${minimized ? " is-minimised" : ""}`}
    role="dialog"
    aria-modal={covering}
    aria-label="Terminal"
    data-lenis-prevent
    onPointerDown={(event) => { if (covering && (event.target === event.currentTarget || event.target.classList.contains("mg-term"))) close(); }}
    onKeyDown={(event) => { if (event.key === "Escape" && !event.target.value) close(); }}
  >
    <Suspense fallback={null}>
      <GatewayTerminal
        destinations={GATEWAY_DESTINATIONS}
        onExit={close}
        onNavigate={(route) => { close(); navigate(route, { state: { skipIntro: true } }); }}
        onMinimizedChange={setMinimized}
        restoreCount={restoreCount}
      />
    </Suspense>
  </div>, document.body);
}
