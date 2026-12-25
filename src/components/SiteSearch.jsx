import React, { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FiSearch } from "react-icons/fi";
import { CERTIFICATIONS, DOC_GROUPS, LEARNING_GROUPS, WORKS_PAGES } from "../data/works.mjs";
import { lockedPlaces, placesOf } from "../data/places.mjs";
import Lock from "../locks/Lock";
import { useLocks } from "../locks/locks";
import { onSectionLink } from "../smoothScroll";
import Veil from "./Veil";

// Everything there is to find: its name, where it is, and what it says.
const PLACES = [
  ...WORKS_PAGES.map((page) => ({ href: `/works/${page.id}`, name: page.title, where: "My works", text: page.summary })),
  ...placesOf().filter((place) => place.parent === "projects").map(({ route, name, line }) => ({ href: route, name, where: "My works / Projects", text: line })),
  ...CERTIFICATIONS.map((one) => ({ href: `/works/certifications.html#${one.id}`, name: one.title, where: "My works / Certifications", text: `${one.issuer} ${one.body}` })),
  ...DOC_GROUPS.map((group) => ({ href: `/works/docs.html#${group.id}`, name: /^certification/i.test(group.eyebrow) ? `${group.title} notes` : group.title, where: "My works / Docs", text: group.note })),
  ...LEARNING_GROUPS.flatMap((group) => group.items.map(([name]) => ({ href: "/works/learningsources.html", name, where: `My works / Learning Sources / ${group.title}`, text: "" }))),
  { href: "/about", name: "About this space", where: "This site", text: "Who made it, Discord, GitHub, LinkedIn" },
  { href: "/stats", name: "Stats", where: "This site", text: "Views and visits" },
  { href: "/history", name: "Commit history", where: "This site", text: "Every published change on GitHub" },
  { href: "/games/", name: "Games", where: "This site", text: "Little games that run in your browser" },
  ...lockedPlaces().map(({ route, name, line }) => ({ href: route, name, where: "This site", text: line, locked: true })),
];
// The games have their own list, which is only asked for once somebody searches.
let games = null;
const askGames = () => (games ||= fetch("/games/games.json").then((answer) => (answer.ok ? answer.json() : [])).then((list) => list.filter((game) => game.ready).map((game) => ({ href: `/games/${game.id}/`, name: game.name, where: "Games", text: game.line }))).catch(() => { games = null; return []; }));
// What the field offers before anybody has typed something.
const FIRST = ["/works/projects.html", "/works/docs.html", "/works/certifications.html", "/works/learningsources.html", "/games/", "/about", "/stats", "/history"].map((href) => PLACES.find((place) => place.href === href)).filter(Boolean);
const IS_APPLE = /mac|iphone|ipad|ipod/i.test(navigator.userAgentData?.platform || navigator.platform || "");

// An icon in the header that unrolls into a field. Ctrl K opens it from anywhere on the page.
// In Light its texts come first, down to the single passage.
export default function SiteSearch({ light = false }) {
  const [open, setOpen] = useState(false), [words, setWords] = useState(""), unlocked = useLocks().open;
  const all = useRef(null), field = useRef(null), icon = useRef(null);
  const [leaves, setLeaves] = useState(null); // what was found, while it fades away
  const wanted = words.trim().toLowerCase(), [library, setLibrary] = useState(null), [play, setPlay] = useState([]);
  useEffect(() => {
    if (!open) return;
    askGames().then(setPlay);
    if (unlocked) import("../light/library").then(setLibrary).catch(() => {});
  }, [open, unlocked]);
  const found = useMemo(() => {
    if (!wanted) return FIRST;
    const passages = library?.findInLibrary(wanted) || [];
    // The name itself first, then names that begin with it, then all others.
    const rank = ({ name, where, text }) => {
      const at = name.toLowerCase().indexOf(wanted);
      if (at === 0) return name.length === wanted.length ? 0 : 1;
      if (at > 0) return /\W/.test(name[at - 1]) ? 2 : 3;
      return `${where} ${text}`.toLowerCase().includes(wanted) ? 4 : 9;
    };
    const places = [...PLACES, ...play].map((place) => [rank(place), place]).filter(([at]) => at < 9).sort((a, b) => a[0] - b[0]).map(([, place]) => place);
    return (light ? [...passages, ...places] : [...places, ...passages]).slice(0, 9);
  }, [wanted, library, light, play]);

  // At once, so that the field has the focus within the tap: only then phones show their keyboard.
  const unroll = () => { flushSync(() => { setOpen(true); setLeaves(null); }); field.current?.focus({ preventScroll: true }); };
  const close = (back) => { flushSync(() => { setOpen(false); setLeaves({ found, wanted }); setWords(""); }); if (back) icon.current?.focus({ preventScroll: true }); };
  useEffect(() => { if (!leaves) return undefined; const wait = window.setTimeout(() => setLeaves(null), 260); return () => window.clearTimeout(wait); }, [leaves]);
  const now = useRef(null);
  now.current = { open, close };

  useEffect(() => {
    const outside = (event) => { if (now.current.open && !all.current?.contains(event.target)) now.current.close(false); };
    const shortcut = (event) => {
      if (event.key.toLowerCase() !== "k" || event.shiftKey || event.altKey || event.defaultPrevented || (IS_APPLE ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey)) return;
      // Not while the terminal or the menu lies over the page.
      if (all.current?.closest("[inert]") || document.querySelector(".primary-menu[data-open]")) return;
      event.preventDefault();
      unroll();
      field.current?.select();
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", shortcut);
    return () => { document.removeEventListener("pointerdown", outside); window.removeEventListener("keydown", shortcut); };
  }, []);

  const keys = (event) => {
    if (event.key === "Escape") { event.preventDefault(); if (wanted) { setWords(""); field.current?.focus(); } else close(true); return; }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && !(event.key === "Enter" && event.target === field.current)) return;
    const rows = [...all.current.querySelectorAll(".site-search-found a")], at = rows.indexOf(document.activeElement);
    if (!rows.length) return;
    event.preventDefault();
    if (event.key === "Enter") rows[0].click();
    else if (event.key === "ArrowUp" && at <= 0) field.current.focus();
    else rows[(at + (event.key === "ArrowDown" ? 1 : -1)) % rows.length].focus();
  };
  const go = (event) => {
    const { hash, pathname } = new URL(event.currentTarget.href), link = event.currentTarget;
    if (pathname !== window.location.pathname || !hash) { window.setTimeout(() => close(false), 0); return; }
    // On this page already. It can only glide there once the page may be scrolled again.
    const { button, metaKey, ctrlKey, shiftKey, altKey } = event;
    if (button === 0 && !(metaKey || ctrlKey || shiftKey || altKey)) event.preventDefault();
    close(false);
    window.requestAnimationFrame(() => onSectionLink({ button, metaKey, ctrlKey, shiftKey, altKey, currentTarget: link, preventDefault: () => {} }));
  };
  const rows = open ? { found, wanted } : leaves;

  return <>
  <Veil on={open} keep={all} className="is-search" onPress={() => close(false)} />
  <div className="site-search" role="search" data-open={open || undefined} data-leaves={leaves ? "" : undefined} ref={all} onKeyDown={keys}>
    <div className="site-search-bar">
      <FiSearch aria-hidden="true" />
      <input ref={field} type="search" value={words} placeholder="Search" aria-label="Search the site" inert={!open} onChange={(event) => setWords(event.target.value)} />
      <kbd aria-hidden="true">{IS_APPLE ? "⌘ K" : "Ctrl K"}</kbd>
      {!open && <button ref={icon} type="button" aria-label="Search the site" title="Search" aria-keyshortcuts={IS_APPLE ? "Meta+K" : "Control+K"} onClick={unroll} />}
    </div>
    <span className="site-search-status" role="status">{open && wanted ? `${found.length} found` : ""}</span>
    {rows && <div className="site-search-found" data-lenis-prevent inert={!open}>
      {rows.found.map((place, i) => <a key={place.href + place.name} href={place.href} style={{ "--i": i }} onClick={go}><strong>{place.name}{place.locked && <Lock open={unlocked} label={unlocked ? undefined : "locked"} />}</strong>{place.line && <em>{place.line}</em>}<span>{place.where}</span></a>)}
      {!rows.found.length && <p>Nothing on this site matches that.</p>}
    </div>}
  </div>
  </>;
}
