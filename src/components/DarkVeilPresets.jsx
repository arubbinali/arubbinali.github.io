import { useEffect, useRef, useState } from "react";
import DarkVeil from "../@/components/DarkVeil";
import "./DarkVeilPresets.css";

// <DarkVeil />'s own presets, verbatim from the library's demo preset table:
// every preset spreads SHAPE and overrides only the props it changes, so the
// component's documented defaults fill in the rest.
const SHAPE = {
  speed: 0.5,
  scale: 1,
  rotation: 0,
  flow: 1,
  warp: 0,
  variation: 0,
  sheen: 0,
  glow: 0.4,
};

export const DARK_VEIL_PRESETS = [
  { name: "silver", ...SHAPE, color: "#b4b4c4", glow: 0.2 },
  { name: "veil", ...SHAPE, color: "#6b12ff" },
  { name: "ember", ...SHAPE, color: "#ff4d1a", variation: 3 },
  { name: "jade", ...SHAPE, color: "#10b981", variation: 7, rotation: 180, glow: 0.6 },
  { name: "storm", ...SHAPE, color: "#3d5afe", speed: 1, flow: 2.2, warp: 0.6, variation: 5 },
];

const CYCLE_MS = 5000;
const FADE_MS = 1600;

// Two veils stacked on top of each other: the next preset is drawn on the
// hidden layer, then its opacity fades in while the previous one fades out.
export default function DarkVeilPresets({ className = "" }) {
  const [slot, setSlot] = useState(0);
  const [index, setIndex] = useState(0);
  const [layers, setLayers] = useState(() => [DARK_VEIL_PRESETS[0], DARK_VEIL_PRESETS[0]]);
  const [pausedSlot, setPausedSlot] = useState(1);
  const [reduced, setReduced] = useState(false);
  const indexRef = useRef(0);
  const slotRef = useRef(0);
  const reducedRef = useRef(false);
  const fadeTimer = useRef(null);

  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query) return undefined;
    const sync = () => {
      reducedRef.current = query.matches;
      setReduced(query.matches);
    };
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => () => window.clearTimeout(fadeTimer.current), []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = (indexRef.current + 1) % DARK_VEIL_PRESETS.length;
      // Always fade into the layer that is currently hidden. With an odd number
      // of presets the wrap-around would otherwise land on the visible layer,
      // which is why Storm -> veil used to switch with no transition.
      const incoming = 1 - slotRef.current;
      const outgoing = 1 - incoming;
      slotRef.current = incoming;
      indexRef.current = next;
      window.clearTimeout(fadeTimer.current);
      setPausedSlot(-1);
      setLayers((current) => current.map((layer, position) => (position === incoming ? DARK_VEIL_PRESETS[next] : layer)));
      setSlot(incoming);
      setIndex(next);
      if (reducedRef.current) setPausedSlot(outgoing);
      else fadeTimer.current = window.setTimeout(() => setPausedSlot(outgoing), FADE_MS);
    }, CYCLE_MS);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(fadeTimer.current);
    };
  }, []);

  return (
    <div
      className={`dark-veil-presets ${className}`.trim()}
      data-preset={DARK_VEIL_PRESETS[index].name}
      aria-hidden="true"
    >
      {layers.map(({ name, ...settings }, position) => (
        <div
          key={position}
          className={`dark-veil-layer${slot === position ? " is-visible" : ""}`}
          style={{ transitionDuration: reduced ? "0ms" : `${FADE_MS}ms` }}
        >
          <DarkVeil {...settings} paused={pausedSlot === position} />
        </div>
      ))}
    </div>
  );
}
