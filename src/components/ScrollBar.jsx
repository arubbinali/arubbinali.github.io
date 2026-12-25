import React, { useEffect, useRef } from "react";
import { glideTo, jumpTo } from "../smoothScroll";

// A slim scrollbar that belongs to the page, so that the ink of the light switch reaches it too.
// The browser's own one is hidden, and everything else about scrolling is still the browser's.
export default function ScrollBar() {
  const bar = useRef(null);
  useEffect(() => {
    const track = bar.current, thumb = track.firstChild, root = document.documentElement;
    let frame = 0, rest = 0, held = null;
    const size = () => { const all = root.scrollHeight, view = window.innerHeight; return { all, view, long: Math.max(44, (view / all) * view), way: all - view }; };
    const lay = () => {
      frame = 0;
      const { view, long, way } = size();
      track.toggleAttribute("data-none", way < 4);
      thumb.style.height = `${long}px`;
      thumb.style.transform = `translateY(${way > 0 ? (Math.min(way, Math.max(0, window.scrollY)) / way) * (view - long) : 0}px)`;
    };
    const soon = () => { frame ||= window.requestAnimationFrame(lay); };
    const scrolled = () => {
      soon();
      track.dataset.on = "";
      window.clearTimeout(rest);
      rest = window.setTimeout(() => { if (!held) delete track.dataset.on; }, 1100);
    };
    const down = (event) => {
      if (event.button) return;
      event.preventDefault();
      const box = thumb.getBoundingClientRect(), { view, long, way } = size();
      if (event.clientY < box.top || event.clientY > box.bottom) { glideTo(((event.clientY - long / 2) / (view - long)) * way, 0.7); return; }
      held = { from: event.clientY - box.top };
      track.setPointerCapture(event.pointerId);
      track.dataset.held = "";
    };
    const move = (event) => { if (!held) return; const { view, long, way } = size(); jumpTo(Math.max(0, Math.min(way, ((event.clientY - held.from) / (view - long)) * way))); };
    const up = () => { held = null; delete track.dataset.held; scrolled(); };
    const watch = new ResizeObserver(soon);
    watch.observe(document.body);
    window.addEventListener("scroll", scrolled, { passive: true });
    window.addEventListener("resize", soon);
    track.addEventListener("pointerdown", down);
    track.addEventListener("pointermove", move);
    track.addEventListener("pointerup", up);
    track.addEventListener("pointercancel", up);
    lay();
    return () => { watch.disconnect(); window.cancelAnimationFrame(frame); window.clearTimeout(rest); window.removeEventListener("scroll", scrolled); window.removeEventListener("resize", soon); };
  }, []);
  return <div className="scroll-bar" ref={bar} aria-hidden="true"><i /></div>;
}
