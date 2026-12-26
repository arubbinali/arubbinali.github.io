import React, { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useLocation } from "react-router-dom";

const RISE = "cubic-bezier(.16, 1, .3, 1)";
const quiet = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// The versions of a project, the newest first. Their dates stand under its name, and the one that is
// chosen takes the place of the other. All of them are on the page the whole time, so each has an
// address of its own, and readers without JavaScript get every word.
//   `list`: { id, name }, `children`: what to show of one of them.
export default function Versions({ of, title, list, children }) {
  const { hash } = useLocation();
  const [first] = useState(() => (list.find((one) => hash === `#${of}-${one.id}`) || list[0]).id);
  const [chosen, setChosen] = useState(first), [at, setAt] = useState(first); // the word that is underlined, and what is there
  const root = useRef(null), wish = useRef(first), leaving = useRef(null);

  // The old one makes room quickly, and the new one comes up in its place.
  const turn = useCallback((to, still) => {
    if (wish.current === to) return;
    const box = (id) => root.current.querySelector(`:scope > [data-version="${id}"]`);
    wish.current = to;
    setChosen(to);
    const show = () => {
      flushSync(() => setAt(wish.current));
      const now = box(wish.current);
      now.querySelectorAll("[data-rise]").forEach((one) => { one.dataset.rise = "up"; });
      if (!still && !quiet()) [...now.children].forEach((one, i) => one.animate([{ opacity: 0, transform: "translateY(26px)" }, { opacity: 1, transform: "none" }], { duration: 1100, delay: Math.min(i, 5) * 60, easing: RISE, fill: "backwards" }));
    };
    if (still || quiet()) { leaving.current?.cancel(); leaving.current = null; show(); return; }
    // Clicked again before the old one is gone: it turns around, or leaves after all.
    const back = !box(to).hidden, shown = root.current.querySelector(":scope > .version:not([hidden])");
    const go = leaving.current ??= shown.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-12px)" }], { duration: 200, easing: "cubic-bezier(.4, 0, 1, 1)", fill: "forwards" });
    if ((go.playbackRate < 0) !== back) go.reverse();
    go.onfinish = () => { leaving.current = null; if (!back) show(); go.cancel(); };
  }, []);

  // Whatever leads to a version from somewhere else shows it first: see scrollToSection.
  useEffect(() => {
    const node = root.current, reveal = (event) => { const one = event.target.closest("[data-version]"); if (one) turn(one.dataset.version, true); };
    node.addEventListener("reveal", reveal);
    return () => node.removeEventListener("reveal", reveal);
  }, [turn]);

  const choose = (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    window.history.replaceState(window.history.state, "", event.currentTarget.hash);
    turn(event.currentTarget.dataset.of);
  };

  return <div className="versions" ref={root}>
    <nav className="choice" aria-label={`Versions of ${title}`}>{list.map(({ id, name }) => <a key={id} href={`#${of}-${id}`} data-of={id} aria-current={chosen === id ? "true" : undefined} onClick={choose}>{name}</a>)}</nav>
    {list.map((one) => <div key={one.id} className="version" id={`${of}-${one.id}`} data-version={one.id} data-lands={of} hidden={at !== one.id || undefined}>
      <h3 className="version-name">{one.name}</h3>
      {children(one)}
    </div>)}
  </div>;
}
