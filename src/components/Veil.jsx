import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { onlyThese } from "../onlyThese";
import { holdScroll } from "../smoothScroll";
import "./veil.css";

const FADE = 560;

// For what lies over a whole page, header and all. Light and dark can still be switched there.
// The copies of the pages for readers without JavaScript have nothing to lie over.
export const Over = ({ children }) => (typeof document === "undefined" ? null : createPortal(children, document.getElementById("root") || document.body));

// Whether something is still to be seen while it closes: "open", "closing" or "".
export function useStay(on, ms = 300) {
  const [state, setState] = useState(on ? "open" : "");
  useEffect(() => {
    if (on) { setState("open"); return undefined; }
    setState((now) => (now ? "closing" : now));
    const wait = window.setTimeout(() => setState(""), ms);
    return () => window.clearTimeout(wait);
  }, [on, ms]);
  return on ? "open" : state;
}

// Lies between the page and whatever is open over it: the page goes out of focus and, unless it is
// `free`, out of reach. `keep` is what lies above the veil. Pressing the veil closes it.
export default function Veil({ on, onPress, keep, free = false, className = "" }) {
  const [state, setState] = useState("off");

  useEffect(() => {
    if (on) {
      let frame = window.requestAnimationFrame(() => { frame = window.requestAnimationFrame(() => setState("on")); });
      setState((now) => (now === "off" ? "in" : now));
      return () => window.cancelAnimationFrame(frame);
    }
    setState((now) => (now === "off" ? now : "out"));
    const wait = window.setTimeout(() => setState("off"), FADE);
    return () => window.clearTimeout(wait);
  }, [on]);

  const kept = useRef(keep);
  kept.current = keep;
  useEffect(() => {
    if (!on || free) return undefined;
    const back = onlyThese(kept.current?.current, document.querySelector(".theme-toggle"), document.querySelector(".veil"));
    holdScroll(true);
    document.documentElement.classList.add("has-veil");
    return () => { back(); holdScroll(false); document.documentElement.classList.remove("has-veil"); };
  }, [on, free]);

  return state === "off" ? null : <div className={`veil ${className}`} data-on={state === "on" || undefined} aria-hidden="true" onPointerDown={(event) => { event.preventDefault(); onPress?.(); }} />;
}
