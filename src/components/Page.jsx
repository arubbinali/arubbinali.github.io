import React, { useEffect, useMemo, useState } from "react";
import { FiArrowRight, FiArrowUpRight } from "react-icons/fi";
import { useLocation } from "react-router-dom";
import { LOCKED, lockName, lockRoute } from "../data/locks.mjs";
import Lock from "../locks/Lock";
import { useLocks } from "../locks/locks";
import { WORKS_PAGES } from "../data/works.mjs";
import { afterIntro } from "../intro/playing";
import { onSectionLink, scrollToSection } from "../smoothScroll";
import DustText from "./DustText";
import "./page.css";

// Whatever carries data-rise comes up as soon as it is in view.
export function useRise(ref, key) {
  useEffect(() => {
    const all = [...(ref.current?.querySelectorAll("[data-rise]") || [])];
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    all.forEach((one) => { one.dataset.rise = "wait"; });
    const watch = new IntersectionObserver((seen) => seen.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return;
      target.dataset.rise = "up";
      watch.unobserve(target);
    }), { rootMargin: "0px 0px -7% 0px" });
    const off = afterIntro(() => all.forEach((one) => watch.observe(one)));
    return () => { off(); watch.disconnect(); };
  }, [ref, key]);
}

// To the part of the page that the address names, once the page stands. The opening holds it still.
export function usePlace() {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return undefined;
    let later = 0;
    const off = afterIntro(() => { later = window.setTimeout(() => scrollToSection(decodeURIComponent(hash.slice(1))), 160); });
    return () => { off(); window.clearTimeout(later); };
  }, [hash]);
}

// The way to a page, like the path in the directory, and then its name.
export function PageHead({ way = [], title, children }) {
  return <header className="page-head">
    <nav className="page-way" aria-label="Where this page is"><a href="/">doaor</a>{way.map(([name, href]) => <a key={href} href={href}>{name}</a>)}</nav>
    <DustText as="h1">{title}</DustText>
    {children && <p>{children}</p>}
  </header>;
}

// Which part of the page is being read.
function useReading(ids) {
  const [at, setAt] = useState(null), key = ids.join();
  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const all = key.split(","), line = window.innerHeight * 0.42;
      let now = null;
      for (const id of all) { const part = document.getElementById(id); if (part?.getClientRects().length && part.getBoundingClientRect().top < line) now = id; } // but not what is out of sight
      if (window.scrollY > 0 && window.scrollY + window.innerHeight > document.documentElement.scrollHeight - 8) now = all[all.length - 1];
      setAt(now);
    };
    const soon = () => { frame ||= window.requestAnimationFrame(look); };
    look();
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener("scroll", soon); window.removeEventListener("resize", soon); };
  }, [key]);
  return at;
}

// The parts of a page as a tree, like the one in the directory. It lights up on the way to the
// part you are reading. `items`: { id, name, children }.
export function PageTree({ name, items }) {
  const rows = useMemo(() => {
    const all = [];
    const add = (list, depth, from, way) => list.forEach(({ children = [], ...item }) => {
      const at = all.length + 1;
      all.push({ ...item, depth, up: at - from, count: children.length, way: [...way, item.id] });
      add(children, depth + 1, at, [...way, item.id]);
    });
    add(items, 1, 0, []);
    return all;
  }, [items]);
  const at = useReading(rows.map((row) => row.id)), way = rows.find((row) => row.id === at)?.way || [];
  return <nav className="page-side" aria-label="On this page"><ul className="page-tree">
    <li style={{ "--depth": 0 }} data-folder=""><a href="#top" onClick={toTop}>{name}<small>{items.length}</small></a></li>
    {rows.map((row, i) => <li key={row.id} style={{ "--depth": row.depth, "--up": row.up, "--i": i }} data-folder={row.count ? "" : undefined} data-way={way.includes(row.id) || undefined} data-at={row.id === at || undefined}>
      <a href={`#${row.id}`} onClick={onSectionLink} aria-current={row.id === at ? "location" : undefined}><span>{row.name}</span>{row.count > 0 && <small>{row.count}</small>}</a>
    </li>)}
  </ul></nav>;
}

function toTop(event) {
  event.preventDefault();
  window.history.replaceState(window.history.state, "", window.location.pathname);
  scrollToSection("root");
}

// A button that leads somewhere: out of the site it points up, otherwise along.
export function Pill({ href, children, ...rest }) {
  const out = /^(https?:|\/old\/)/.test(href);
  return <a className="pill" href={href} {...(out && { target: "_blank", rel: "noreferrer" })} {...rest}>{children}{out ? <FiArrowUpRight aria-hidden="true" /> : <FiArrowRight aria-hidden="true" />}</a>;
}

const FOOT = [
  ["My works", WORKS_PAGES.map((page) => [page.title, `/works/${page.id}`])],
  ["This site", [["Home", "/"], ["About", "/about"], ["Stats", "/stats"], ["Commit history", "/history"]]],
  ["Behind the lock", LOCKED.map((id) => [lockName(id), lockRoute(id), true])],
  ["Elsewhere", [["GitHub", "https://github.com/arubbinali"], ["LinkedIn", "https://www.linkedin.com/in/arubbinali"], ["Discord", "https://discord.gg/MhAPygZpQQ"]]],
];
export function PageFoot() {
  const { open } = useLocks();
  return <footer className="page-foot">
    {FOOT.map(([title, links]) => <div key={title}><h2>{title}</h2><ul>{links.map(([name, href, locked]) => <li key={href}><a href={href} {...(/^https?:/.test(href) && { target: "_blank", rel: "noreferrer" })}>{name}{locked && <Lock open={open} label={open ? undefined : "locked"} />}</a></li>)}</ul></div>)}
    <div className="page-foot-end"><a className="pill" data-up="" href="#top" onClick={toTop}>Back to top</a><span>© {new Date().getFullYear()} Arub bin Ali</span></div>
  </footer>;
}
