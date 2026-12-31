import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiX } from "react-icons/fi";
import { holdScroll } from "../smoothScroll";
import "./viewer.css";

const GOING = 340; // as long as viewerOut and viewerDown in viewer.css

// A picture or a video, large, over the page. Esc, the button or a click beside it closes it.
// It fades out by itself and only then calls `onClose`, so whoever shows one just takes it away there.
export default function Viewer({ label, onClose, children }) {
  const close = useRef(null);
  const leave = useRef(onClose);
  leave.current = onClose;
  const box = useRef(null), [closing, setClosing] = useState(false), go = () => setClosing(true);
  useEffect(() => {
    if (!closing) return undefined;
    box.current.querySelector("video")?.pause();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wait = window.setTimeout(() => leave.current(), still ? 0 : GOING);
    return () => window.clearTimeout(wait);
  }, [closing]);
  useEffect(() => {
    const root = document.getElementById("root"), before = document.activeElement;
    const key = (event) => { if (event.key === "Escape") { event.preventDefault(); setClosing(true); } };
    root.inert = true;
    holdScroll(true, "viewer");
    document.documentElement.classList.add("has-viewer");
    window.addEventListener("keydown", key);
    close.current?.focus({ preventScroll: true });
    return () => {
      root.inert = false;
      holdScroll(false, "viewer");
      document.documentElement.classList.remove("has-viewer");
      window.removeEventListener("keydown", key);
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return createPortal(<div className="viewer" ref={box} data-closing={closing || undefined} role="dialog" aria-modal="true" aria-label={label} data-lenis-prevent onClick={(event) => { if (event.target === event.currentTarget) go(); }}>
    <figure>{children}<figcaption><span>{label}</span><button ref={close} type="button" className="pill" onClick={go}><FiX aria-hidden="true" />Close</button></figcaption></figure>
  </div>, document.body);
}
