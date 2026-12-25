import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { FiX } from "react-icons/fi";
import { holdScroll } from "../smoothScroll";
import "./viewer.css";

// A picture or a video, large, over the page. Esc, the button or a click beside it closes it.
export default function Viewer({ label, onClose, children }) {
  const close = useRef(null);
  const leave = useRef(onClose);
  leave.current = onClose;
  useEffect(() => {
    const root = document.getElementById("root"), before = document.activeElement;
    const key = (event) => { if (event.key === "Escape") { event.preventDefault(); leave.current(); } };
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
  return createPortal(<div className="viewer" role="dialog" aria-modal="true" aria-label={label} data-lenis-prevent onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <figure>{children}<figcaption><span>{label}</span><button ref={close} type="button" className="pill" onClick={onClose}><FiX aria-hidden="true" />Close</button></figcaption></figure>
  </div>, document.body);
}
