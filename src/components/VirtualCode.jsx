import React, { useLayoutEffect, useMemo, useRef, useState } from "react";

export function codeWindow(scrollTop, viewportHeight, lineHeight, count) {
  const start = Math.max(0, Math.floor(scrollTop / lineHeight) - 60);
  return { start:Math.min(start, Math.max(0, count - 1)), end:Math.min(count, Math.ceil((scrollTop + viewportHeight) / lineHeight) + 60) };
}

// Every line has its number in front. The number is drawn by the stylesheet, so it is never copied along.
// Keep the scrollbar's full range, but syntax-highlight only the visible window.
export default function VirtualCode({ code, language, paneRef, renderLine }) {
  const lines = useMemo(() => code.split(/\r?\n/), [code]);
  const longest = useMemo(() => lines.reduce((max, line) => Math.max(max, line.replace(/\t/g, "    ").length), 1), [lines]);
  const preRef = useRef(null);
  const [windowRange, setWindowRange] = useState({ start:0, end:80, lineHeight:20 });
  useLayoutEffect(() => {
    const pane = paneRef.current;
    const pre = preRef.current;
    let frame;
    const measure = () => {
      const style = getComputedStyle(pre);
      const lineHeight = parseFloat(style.lineHeight) || 20;
      const top = Math.max(0, pane.getBoundingClientRect().top + pane.clientTop - pre.getBoundingClientRect().top - parseFloat(style.paddingTop));
      const range = codeWindow(top, pane.clientHeight, lineHeight, lines.length);
      setWindowRange((old) => old.start === range.start && old.end === range.end && old.lineHeight === lineHeight ? old : { ...range, lineHeight });
    };
    const schedule = () => { cancelAnimationFrame(frame);frame = requestAnimationFrame(measure); };
    measure();
    pane.addEventListener("scroll", measure, {passive:true});
    window.addEventListener("resize", schedule);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    observer?.observe(pane);
    observer?.observe(pre);
    return () => { cancelAnimationFrame(frame);pane.removeEventListener("scroll", measure);window.removeEventListener("resize", schedule);observer?.disconnect(); };
  }, [lines.length, paneRef]);
  const { start, end, lineHeight } = windowRange, digits = String(lines.length).length;
  return <pre ref={preRef} className="works-virtual-code" style={{"--digits":digits, minWidth:`calc(${longest + digits}ch + 5.5rem)`}}><code className={`language-${language}`}>
    <span aria-hidden="true" style={{display:"block",height:start * lineHeight}}/>
    {lines.slice(start, end).map((line, index) => <span className="works-code-line" data-line={start + index + 1} key={start + index} style={{display:"block",height:lineHeight}}>{renderLine(line, language, start + index) || "\u00a0"}</span>)}
    <span aria-hidden="true" style={{display:"block",height:Math.max(0, lines.length - end) * lineHeight}}/>
  </code></pre>;
}
