import React, { useEffect, useId } from "react";
import { prepareInk, turnLight, useWish } from "./theme";

// Light mode or dark mode. The moon becomes a sun: its shadow slides off, and the rays come out.
export default function ThemeToggle({ className = "" }) {
  const light = useWish(), shadow = useId(), label = light ? "Switch to dark mode" : "Switch to light mode";
  useEffect(prepareInk, []);
  return <button type="button" className={`theme-toggle ${className}`} aria-label={label} title={label} onClick={turnLight}>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7">
      <mask id={shadow}><rect width="24" height="24" fill="#fff" stroke="none" /><circle className="theme-toggle-shadow" cx="17" cy="7.5" r="7.2" fill="#000" stroke="none" /></mask>
      <circle className="theme-toggle-disc" cx="12" cy="12" r="8" fill="currentColor" stroke="none" mask={`url(#${shadow})`} />
      <g className="theme-toggle-rays">{[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => <path key={turn} d="M12 1.6v2.5" transform={`rotate(${turn} 12 12)`} />)}</g>
    </svg>
  </button>;
}
