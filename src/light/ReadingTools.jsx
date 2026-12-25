import React, { useCallback, useEffect, useRef, useState } from "react";

export const TINTS = [["plain", "Plain"], ["stillwater", "Stillwater"], ["sepia", "Sepia"], ["sage", "Sage"], ["aubergine", "Aubergine"]];

// The typefaces of the Arabic, the better one first.
const ARABIC = ["King Fahd Complex V2", "Uthmanic Hafs"].map((name) => [`400 40px "${name}"`, "س"]);

const read = (key, first) => { try { return window.localStorage.getItem(key) ?? first; } catch { return first; } };
function useKept(key, first) {
  const [value, setValue] = useState(() => read(key, first));
  const keep = useCallback((next) => { setValue(next); try { window.localStorage.setItem(key, next); } catch { /* Storage may be disabled. */ } }, [key]);
  return [value, keep];
}

// Is the typeface of the Arabic there? It comes from far away, and sometimes only the second one
// does. Without waiting, a verse would change its face and break its lines anew under the eyes of
// whoever is reading. After three seconds the reading starts anyway.
export function useArabic() {
  const [there, setThere] = useState(() => { try { return document.fonts.check(...ARABIC[0]); } catch { return true; } });
  useEffect(() => {
    if (there) return undefined;
    let gone = false;
    const go = () => { if (!gone) setThere(true); }, late = window.setTimeout(go, 3000);
    document.fonts.load(...ARABIC[0]).catch(() => document.fonts.load(...ARABIC[1])).then(go, go);
    return () => { gone = true; window.clearTimeout(late); };
  }, [there]);
  return there;
}

// The tint lies on every page of Light, for as long as you are there.
export function useTint() {
  // Those who had chosen one of the earlier reading themes keep its colour.
  const [tint, setTint] = useKept("doaor-tint", TINTS.some(([id]) => id === read("doaor-theme")) ? read("doaor-theme") : "plain");
  useEffect(() => {
    const root = document.documentElement;
    if (tint === "plain") delete root.dataset.tint; else root.dataset.tint = tint;
    return () => { delete root.dataset.tint; };
  }, [tint]);
  return [tint, setTint];
}

// Only one paragraph is in the light: the one you are at.
export function useFocus(article) {
  const [focus, setFocus] = useState(false), anchor = useRef(null);
  const set = useCallback((on) => {
    const all = [...(article.current?.children || [])], line = window.innerHeight * 0.4;
    const one = all.find((part) => part.getBoundingClientRect().bottom > line) || all.at(-1);
    anchor.current = one && window.scrollY > 40 ? [one, one.getBoundingClientRect().top] : null;
    document.documentElement.toggleAttribute("data-focus", on);
    setFocus(on);
  }, [article]);
  useEffect(() => {
    // The page is laid out anew, and what you were reading stays where it was.
    if (anchor.current) { const [one, top] = anchor.current; window.scrollBy(0, one.getBoundingClientRect().top - top); anchor.current = null; }
    if (!focus) return undefined;
    let frame = 0, lit = null;
    const look = () => {
      frame = 0;
      const line = window.innerHeight * 0.4;
      let best = null, gap = Infinity;
      for (const part of article.current?.children || []) {
        const { top, bottom } = part.getBoundingClientRect(), away = top > line ? top - line : bottom < line ? line - bottom : 0;
        if (away < gap) { gap = away; best = part; }
      }
      if (best === lit) return;
      lit?.removeAttribute("data-lit");
      lit = best;
      lit?.setAttribute("data-lit", "");
    };
    const soon = () => { frame ||= window.requestAnimationFrame(look); };
    const leave = (event) => { if (event.key === "Escape" && !event.defaultPrevented) set(false); };
    look();
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    window.addEventListener("keydown", leave);
    return () => { lit?.removeAttribute("data-lit"); window.cancelAnimationFrame(frame); window.removeEventListener("scroll", soon); window.removeEventListener("resize", soon); window.removeEventListener("keydown", leave); };
  }, [focus, article, set]);
  useEffect(() => () => { document.documentElement.removeAttribute("data-focus"); }, []);
  return [focus, set];
}

// How large, on what colour, and how much of it.
export default function ReadingTools({ article, tint, setTint }) {
  const [size, setSize] = useKept("doaor-reading-size", "1"), [focus, setFocus] = useFocus(article);
  useEffect(() => { article.current?.style.setProperty("--size", size); }, [article, size]);
  return <div className="reading-tools">
    <label className="reading-size"><span aria-hidden="true">A</span><input type="range" min=".85" max="1.45" step=".05" value={size} style={{ "--at": (size - 0.85) / 0.6 }} onChange={(event) => setSize(event.target.value)} aria-label="Text size" aria-valuetext={`${Math.round(size * 100)} percent`} /><b aria-hidden="true">A</b></label>
    <div className="reading-tints" role="group" aria-label="Colour of the page">{TINTS.map(([id, name]) => <button key={id} type="button" data-of={id} aria-pressed={tint === id} aria-label={name} title={name} onClick={() => setTint(id)}><i className="in-colour" /></button>)}<span aria-hidden="true">{TINTS.find(([id]) => id === tint)?.[1]}</span></div>
    <button type="button" className="pill" aria-pressed={focus} onClick={() => setFocus(!focus)}>{focus ? "Leave focus" : "Focus"}</button>
  </div>;
}
