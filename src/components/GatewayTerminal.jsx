import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FiAward, FiCode, FiFolder, FiHelpCircle, FiMail, FiMonitor, FiSearch, FiSidebar } from "react-icons/fi";
import { useLocation, useNavigate } from "react-router-dom";
import { PLACES, findPlaces, gamePlaces } from "../data/find.mjs";
import { useGames } from "../data/games";
import { CHANGES, MONTHS } from "../generated/history";
import Lock from "../locks/Lock";
import { lockAgain, openWith, tryWord, useLocks } from "../locks/locks";
import { Block, Hello } from "../terminal/Blocks";
import Finder from "../terminal/Finder";
import Prompt from "../terminal/Prompt";
import SiteMap from "../terminal/SiteMap";
import { MAX_TABS, at, detectBrowser, detectOS, formatUptime, linesOf, mapOf, pageAt, promptFor, runLine, themeLabel, welcome } from "../terminal/engine.mjs";
import { useBox } from "../terminal/useBox";
import { turnLight, useWish } from "../theme/theme";
import "../terminal/terminal.css";

const KEPT = { theme: "doaor-terminal-theme", history: "doaor-terminal-history", size: "doaor-terminal-size", map: "doaor-terminal-map" };
const remember = (name, value) => { try { if (value === null) window.localStorage.removeItem(KEPT[name]); else window.localStorage.setItem(KEPT[name], value); } catch { /* Then it is only for this visit. */ } };
const recall = (name) => { try { return window.localStorage.getItem(KEPT[name]); } catch { return null; } };
const past = () => { try { const all = JSON.parse(recall("history") || "[]"); return Array.isArray(all) ? all.filter((one) => typeof one === "string").slice(0, 50) : []; } catch { return []; } };
const media = (query) => typeof window.matchMedia === "function" && window.matchMedia(query).matches;

const AGENT = window.navigator.userAgent || "", SYSTEM = detectOS(window.navigator.userAgentData?.platform || window.navigator.platform || "", AGENT), IS_APPLE = SYSTEM === "macOS" || SYSTEM === "iOS";
const ownStyle = () => (IS_APPLE ? "mac" : "windows");
const styleKept = () => { const kept = recall("theme"); return kept === "windows" || kept === "mac" ? kept : "windows"; };
const SIZES = [12.5, 14, 15.5, 17.5, 20], TRIES = 3, TOTAL = MONTHS.reduce((sum, [, many]) => sum + many, 0), CTRL = IS_APPLE ? "⌘" : "Ctrl";
const QUICK = [["projects", "Projects", FiFolder], ["certs", "Certs", FiAward], ["skills", "Skills", FiCode], ["contact", "Contact", FiMail], ["help", "Help", FiHelpCircle]];
const GLYPHS = { minimise: "M2.5 7h9", maximise: "M3 3h8v8H3z", restore: "M3 5h6v6H3zM5 5V3h6v6H9", close: "M3.2 3.2l7.6 7.6m0-7.6-7.6 7.6", add: "M7 2.6v8.8M2.6 7h8.8" };
const Glyph = ({ name }) => <svg className="tm-glyph" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={GLYPHS[name]} /></svg>;

let count = 0;
const next = () => (count += 1);

// The terminal of the site: on the main page, and as a window over every other one.
export default function GatewayTerminal({ onExit, onNavigate, onMinimizedChange, restoreCount = 0, active: on = true }) {
  const navigate = useNavigate(), here = useLocation().pathname, { open: unlocked } = useLocks(), light = useWish(), games = useGames(on);
  const [library, setLibrary] = useState(null); // the texts of Light, once they may be read
  useEffect(() => { if (on && unlocked) import("../light/library").then(setLibrary).catch(() => {}); }, [on, unlocked]);
  const texts = unlocked && library ? library.ENTRIES : null;
  const map = useMemo(() => mapOf(games, texts?.map(({ id, title, description }) => ({ id, name: title, line: description, route: `/light/${id}` }))), [games, texts]);
  const places = useMemo(() => [...PLACES, ...gamePlaces(games)], [games]);
  const find = useCallback((words) => [...findPlaces(words, places), ...(texts ? library.findInLibrary(words) : [])], [places, texts, library]);
  const read = useCallback((id) => {
    const entry = texts?.find((one) => one.id === id), text = entry && library.textOf(entry, library.READERS[0]);
    if (!text) return null;
    const begins = text.split(/\n\s*\n/).map((part) => part.replace(/^[#>\s*-]+/, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_`]/g, "").replace(/\s+/g, " ").trim()).find((part) => part.length > 60) || "";
    return { length: id === "signs" ? `${library.READERS.length} readings` : `${library.wordsIn(text).toLocaleString("en-US")} words`, begins: begins.length > 300 ? `${begins.slice(0, 300).replace(/\s\S*$/, "")} …` : begins };
  }, [texts, library]);

  const newTab = () => { const folder = pageAt(map, here), first = welcome({ map, open: unlocked }), path = folder?.children.length ? folder.path : folder?.parent?.path || ""; return { id: next(), path: unlocked || !at(map, path).locked ? path : "", picks: first.picks, history: past(), ask: null, blocks: [{ id: next(), hello: true, entries: first.entries }] }; };
  const [style, setStyle] = useState(styleKept), [tabs, setTabs] = useState(() => [newTab()]), [tabId, setTabId] = useState(() => tabs[0].id);
  const [size, setSize] = useState(() => { const kept = Number(recall("size")); return recall("size") !== null && SIZES[kept] ? kept : 1; });
  const [narrow, setNarrow] = useState(() => media("(max-width: 720px)")), [touch] = useState(() => media("(pointer: coarse)"));
  const [mapOn, setMapOn] = useState(() => !narrow && recall("map") !== "0"), [finding, setFinding] = useState(false);
  const [large, setLarge] = useState(false), [small, setSmall] = useState(false), [leaving, setLeaving] = useState([]), [begun, setBegun] = useState(on), [away, setAway] = useState(false);
  const root = useRef(null), frame = useRef(null), scroll = useRef(null), field = useRef(null), prompt = useRef(null), strip = useRef(null), tabNodes = useRef(new Map());
  const drafts = useRef(new Map()), places0 = useRef(new Map()), follows = useRef(true), timers = useRef(new Set()), since = useRef(Date.now());
  const [box, grab] = useBox(frame, narrow || large);
  const tab = tabs.find((one) => one.id === tabId) || tabs[0];

  useEffect(() => { if (on) setBegun(true); }, [on]);
  useEffect(() => { const all = timers.current; return () => all.forEach((one) => window.clearTimeout(one)); }, []);
  const later = (what, ms) => { const timer = window.setTimeout(() => { timers.current.delete(timer); what(); }, ms); timers.current.add(timer); };
  const focus = () => { if (!touch) window.requestAnimationFrame(() => field.current?.focus({ preventScroll: true })); };
  const change = (id, patch) => setTabs((all) => all.map((one) => (one.id === id ? { ...one, ...(typeof patch === "function" ? patch(one) : patch) } : one)));
  const note = (id, block, ...entries) => change(id, (one) => ({ blocks: one.blocks.map((other) => (other.id === block ? { ...other, entries: [...other.entries, ...entries] } : other)) }));
  const add = (id, block) => change(id, (one) => ({ blocks: [...one.blocks.slice(-119), { id: next(), entries: [], ...block }] }));

  const goTo = (route) => {
    if (/^\/(games|old)(\/|$)/.test(route)) { window.location.assign(route); return; } // these are not part of the app
    if (onNavigate) onNavigate(route); else navigate(route, { state: { skipIntro: true } });
  };
  const wear = (value) => { setStyle(value === "auto" ? ownStyle() : value); remember("theme", value === "auto" ? null : value); };
  const grow = (by) => { const to = by === 0 ? 1 : Math.max(0, Math.min(SIZES.length - 1, size + by)); setSize(to); remember("size", String(to)); return to; };
  const showMap = (value) => { setMapOn(value); if (!narrow) remember("map", value ? "1" : "0"); };
  const copy = async (text) => { try { await window.navigator.clipboard.writeText(text); return true; } catch { return false; } };

  // Whatever a line leaves to do.
  const perform = (effect, id, block, before) => {
    if (effect.type === "open") later(() => goTo(effect.route), 260);
    else if (effect.type === "step") later(() => (onNavigate ? onNavigate(effect.by) : navigate(effect.by)), 200);
    else if (effect.type === "exit") onExit?.();
    else if (effect.type === "clear") change(id, { blocks: [] });
    else if (effect.type === "ask") change(id, { ask: { ...effect, tries: 0 } });
    else if (effect.type === "lock") lockAgain();
    else if (effect.type === "light") { if (light !== effect.value) turnLight(); }
    else if (effect.type === "theme") wear(effect.value);
    else if (effect.type === "visits") note(id, block.id, { kind: "visits", range: effect.range });
    else if (effect.type === "finder") setFinding(true);
    else if (effect.type === "map") { showMap(!mapOn); note(id, block.id, { text: mapOn ? "The map is away." : "The map is there.", tone: "hint" }); }
    else if (effect.type === "size") { const to = grow(effect.by); note(id, block.id, { text: to === size && effect.by ? `They do not get any ${effect.by > 0 ? "larger" : "smaller"}.` : to === 1 ? "The letters have their usual size." : `The letters are ${to > size ? "larger" : "smaller"} now.`, tone: "hint" }); }
    else if (effect.type === "copy") {
      const ran = before.filter((one) => !one.hello), text = effect.text ?? (effect.all ? ran : ran.slice(-1)).map((one) => [`${one.prompt} ${one.input}`, ...one.entries.flatMap(linesOf)].join("\n")).join("\n\n");
      if (!text) note(id, block.id, { text: "There is nothing to copy yet.", tone: "dim" });
      else copy(text).then((done) => note(id, block.id, done ? { text: "Copied.", tone: "hint" } : { text: "The browser does not let the terminal copy.", tone: "error" }));
    }
  };

  const run = (raw) => {
    const line = String(raw || "").trim();
    if (!line) return;
    if (small) setSmall(false);
    if (narrow && mapOn) setMapOn(false);
    const out = runLine({ theme: style, map, path: tab.path, history: tab.history, picks: tab.picks, open: unlocked, here, light, changes: CHANGES, total: TOTAL, find, read }, line, {
      apple: IS_APPLE, env: { site: window.location.host, built: `React ${React.version.split(".")[0]}`, system: SYSTEM, browser: detectBrowser(AGENT), screen: `${window.innerWidth} x ${window.innerHeight}`, uptime: formatUptime(Date.now() - since.current) },
    });
    const ran = out.ran || line, history = [ran, ...tab.history.filter((one) => one !== ran)].slice(0, 50), block = { id: next(), prompt: promptFor(style, tab.path, narrow), input: ran, entries: out.entries };
    remember("history", JSON.stringify(history));
    follows.current = true;
    change(tab.id, (one) => ({ blocks: [...one.blocks.slice(-119), block], history, ask: null, path: out.patch.path ?? one.path, picks: out.patch.picks ?? one.picks }));
    out.effects.forEach((effect) => perform(effect, tab.id, block, tab.blocks));
    focus();
  };

  // The password is neither shown nor kept anywhere.
  const answer = (word) => {
    const { name, then, tries } = tab.ask, key = tryWord(word), more = tries + 1 < TRIES, said = { prompt: `Password for ${name || "the locked pages"}:`, input: "•".repeat(Math.min(12, word.length)), secret: true };
    follows.current = true;
    if (!key) {
      add(tab.id, { ...said, entries: [more ? { text: "That is not it. Try again.", tone: "error" } : { segments: [{ text: "That is not it either. " }, { text: "unlock", run: "unlock" }, { text: " asks again." }], tone: "error" }] });
      change(tab.id, (one) => ({ ask: more ? { ...one.ask, tries: tries + 1 } : null }));
      return;
    }
    openWith(key);
    add(tab.id, { ...said, entries: [{ text: then ? "Unlocked." : "Unlocked. All pages are open now.", tone: "hint" }] });
    change(tab.id, { ask: null });
    if (then) later(() => now.current.run(then), 420); // what was wanted in the first place
  };
  const giveUp = (value) => { add(tab.id, { prompt: tab.ask ? `Password for ${tab.ask.name || "the locked pages"}:` : promptFor(style, tab.path, narrow), input: tab.ask ? "" : value, secret: true, entries: [{ text: "Cancelled.", tone: "dim" }] }); change(tab.id, { ask: null }); };

  const openTab = () => { if (tabs.length >= MAX_TABS) return; const fresh = newTab(); setTabs((all) => [...all, fresh]); setTabId(fresh.id); focus(); };
  const closeTab = (id) => {
    if (tabs.length === 1) { onExit?.(); return; }
    if (leaving.includes(id)) return;
    setLeaving((all) => [...all, id]);
    if (id === tabId) { const i = tabs.findIndex((one) => one.id === id); selectTab((tabs[i + 1] || tabs[i - 1]).id); }
    later(() => { setTabs((all) => all.filter((one) => one.id !== id)); setLeaving((all) => all.filter((one) => one !== id)); }, 220);
  };
  const selectTab = (id) => { if (scroll.current) places0.current.set(tabId, scroll.current.scrollTop); setTabId(id); focus(); };

  // What the rest of the window calls. It stays the same object, so nothing is drawn again for it.
  const now = useRef({});
  now.current = { run, copy, openTab, closeTab, tabId, mapOn, showMap, finding, setFinding, small, clear: () => change(tab.id, { blocks: [] }), type: (text) => prompt.current?.type(text) };
  const [act] = useState(() => ({ run: (line) => now.current.run(line), copy: (text) => now.current.copy(text), type: (text) => now.current.type(text) }));
  const closeFinder = useCallback(() => { setFinding(false); if (!media("(pointer: coarse)")) window.requestAnimationFrame(() => window.requestAnimationFrame(() => field.current?.focus({ preventScroll: true }))); }, []);
  const keepDraft = useCallback((text) => { drafts.current.set(tabId, text); }, [tabId]);

  // To the last command: all of it, or its beginning if it is longer than the window.
  const settle = useCallback((smooth) => {
    const node = scroll.current, last = node?.querySelector(".tm-log > :last-child");
    if (!node || !last) return;
    const top = last.classList.contains("tm-hello") ? 0 : Math.min(last.offsetTop - 6, node.scrollHeight - node.clientHeight);
    node.scrollTo({ top, behavior: smooth && !media("(prefers-reduced-motion: reduce)") ? "smooth" : "auto" });
  }, []);
  const last = tab.blocks[tab.blocks.length - 1]?.id, seen = useRef(null);
  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = tab.id;
    if (before !== tab.id && places0.current.has(tab.id)) { scroll.current.scrollTop = places0.current.get(tab.id); return; }
    settle(before === tab.id);
  }, [tab.id, last, settle]);
  useEffect(() => {
    const log = scroll.current?.firstElementChild;
    if (!log || !("ResizeObserver" in window)) return undefined;
    const watch = new ResizeObserver(() => { if (follows.current) settle(false); });
    let height = 0;
    const grown = new ResizeObserver(([one]) => { const to = Math.round(one.contentRect.height); if (height && to !== height && follows.current) settle(true); height = to; });
    watch.observe(scroll.current);
    grown.observe(log);
    return () => { watch.disconnect(); grown.disconnect(); };
  }, [settle]);
  const onScroll = () => { const node = scroll.current; follows.current = node.scrollHeight - node.scrollTop - node.clientHeight < 48; };

  useEffect(() => { if (on && !touch && !small) field.current?.focus({ preventScroll: true }); }, [on, touch, small, tabId, tab.ask]);
  useEffect(() => { onMinimizedChange?.(small); }, [small, onMinimizedChange]);
  useEffect(() => { if (restoreCount) setSmall(false); }, [restoreCount]);
  useEffect(() => {
    const query = window.matchMedia?.("(max-width: 720px)"), look = () => { setNarrow(query.matches); if (query.matches) setMapOn(false); }, leave = () => setAway(true), come = () => setAway(false);
    query?.addEventListener("change", look);
    window.addEventListener("blur", leave);
    window.addEventListener("focus", come);
    return () => { query?.removeEventListener("change", look); window.removeEventListener("blur", leave); window.removeEventListener("focus", come); };
  }, []);
  // Over the keyboard of a phone there is less room.
  useEffect(() => {
    const view = window.visualViewport, node = root.current;
    if (!view || !node) return undefined;
    const fit = () => node.style.setProperty("--seen", `${view.height}px`);
    fit();
    view.addEventListener("resize", fit);
    return () => view.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    if (!on) return undefined;
    const onKeyDown = (event) => {
      const own = now.current, key = event.key.toLowerCase(), main = IS_APPLE ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
      if (own.small || own.finding || event.defaultPrevented) return;
      if (main && !event.altKey && !event.shiftKey && (key === "k" || key === "b")) { event.preventDefault(); if (key === "k") own.setFinding(true); else own.showMap(!own.mapOn); return; }
      if (event.ctrlKey && !event.altKey && key === "l") { event.preventDefault(); own.clear(); return; }
      if (event.altKey && !event.ctrlKey && !event.metaKey && (event.code === "KeyT" || event.code === "KeyW")) { event.preventDefault(); if (event.code === "KeyT") own.openTab(); else own.closeTab(own.tabId); return; }
      // Whoever just types means the line, wherever the last click went.
      const { target } = event, ours = target === document.body || target.closest?.(".theme-toggle, .mg-mode") || root.current?.contains(target);
      if (event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) && !target.isContentEditable && ours && !document.querySelector(".lock-gate, .primary-menu[data-open]")) field.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [on]);

  // The line under the tab in front glides along.
  const [mark, setMark] = useState({ x: 0, width: 0 });
  useLayoutEffect(() => {
    const sync = () => { const node = tabNodes.current.get(tabId); if (node) setMark({ x: node.offsetLeft, width: node.offsetWidth }); };
    sync();
    document.fonts?.ready.then(sync);
  }, [tabId, tabs, style, narrow, leaving]);

  const state = useMemo(() => ({ map, path: tab.path, history: tab.history, open: unlocked }), [map, tab.path, tab.history, unlocked]);
  const windowButtons = style === "mac" ? <div className="tm-lights">
    <button type="button" data-is="close" aria-label="Close the terminal" onClick={onExit} /><button type="button" data-is="small" aria-label="Minimise the window" onClick={() => setSmall(true)} />
    {!narrow && <button type="button" data-is="large" aria-label={large ? "Restore the window" : "Maximise the window"} onClick={() => setLarge(!large)} />}
  </div> : <div className="tm-controls">
    <button type="button" aria-label="Minimise the window" onClick={() => setSmall(true)}><Glyph name="minimise" /></button>
    {!narrow && <button type="button" aria-label={large ? "Restore the window" : "Maximise the window"} onClick={() => setLarge(!large)}><Glyph name={large ? "restore" : "maximise"} /></button>}
    <button type="button" data-is="close" aria-label="Close the terminal" onClick={onExit}><Glyph name="close" /></button>
  </div>;

  return <section ref={root} className={`mg-term${on ? "" : " is-inactive"}${small ? " is-minimised" : ""}`} data-style={style} data-away={away || undefined} aria-label="Terminal" aria-hidden={!on} inert={!on || undefined}>
    <div ref={frame} className={`mg-terminal${large ? " is-max" : ""}${small ? " is-minimized" : ""}`} inert={small || undefined} style={{ "--size": `${SIZES[size]}px`, ...(box && !large && !narrow ? { left: box.left, top: box.top, width: box.width, height: box.height } : {}) }}>
      <div className="tm-bar" onPointerDown={grab("move")} onDoubleClick={(event) => { if (!narrow && !event.target.closest("button")) setLarge(!large); }}>
        {style === "mac" && windowButtons}
        <div className="tm-tabs" ref={strip} role="tablist" aria-label="Tabs">
          <i className="tm-mark" aria-hidden="true" style={{ transform: `translateX(${mark.x}px)`, width: mark.width }} />
          {tabs.map((one) => <div key={one.id} className="tm-tab" ref={(node) => { if (node) tabNodes.current.set(one.id, node); else tabNodes.current.delete(one.id); }} data-front={one.id === tabId || undefined} data-leaving={leaving.includes(one.id) || undefined}>
            <button type="button" role="tab" aria-selected={one.id === tabId} onClick={() => selectTab(one.id)}>{one.ask ? "Password" : one.path ? at(map, one.path).id : "doaor"}</button>
            <button type="button" className="tm-tab-close" aria-label="Close this tab" tabIndex={-1} onClick={() => closeTab(one.id)}><Glyph name="close" /></button>
          </div>)}
          {tabs.length < MAX_TABS && <button type="button" className="tm-tab-add" aria-label="Open a new tab" title="New tab (Alt T)" onClick={openTab}><Glyph name="add" /></button>}
        </div>
        <button type="button" className="tm-find" onClick={() => setFinding(true)} aria-label="Find anything" aria-keyshortcuts={IS_APPLE ? "Meta+K" : "Control+K"}><FiSearch aria-hidden="true" /><span>Find anything</span><kbd aria-hidden="true">{CTRL} K</kbd></button>
        {style !== "mac" && windowButtons}
      </div>

      <div className="tm-body" data-map={mapOn || undefined}>
        <SiteMap map={map} path={tab.path} here={here} act={act} unlocked={unlocked} shown={mapOn} />
        <div className="tm-main">
          <div className="tm-scroll" ref={scroll} data-lenis-prevent onScroll={onScroll} onPointerUp={(event) => { if (!event.target.closest("a, button, input") && !window.getSelection()?.toString()) field.current?.focus({ preventScroll: true }); }}>
            <div className="tm-log" role="log" aria-live="polite" key={tab.id}>
              {tab.blocks.map((block) => (block.hello ? <Hello key={block.id} block={block} act={act} on={begun} /> : <Block key={block.id} block={block} act={act} />))}
            </div>
          </div>
          <Prompt key={tab.id} ref={prompt} prompt={promptFor(style, tab.path, narrow)} ask={tab.ask} state={state} draft={drafts.current.get(tab.id)} touch={touch} narrow={narrow} on={on && !small} field={field}
            onDraft={keepDraft} onRun={run} onAnswer={answer} onGiveUp={giveUp} onPage={(way) => scroll.current?.scrollBy({ top: way * 0.85 * scroll.current.clientHeight, behavior: "smooth" })} />
        </div>
      </div>

      <div className="tm-foot">
        <div className="tm-quick" role="group" aria-label="Quick commands">
          <button type="button" aria-pressed={mapOn} title={`Map of the site (${CTRL} B)`} onClick={() => showMap(!mapOn)}><FiSidebar aria-hidden="true" />Map</button>
          {narrow && <button type="button" onClick={() => setFinding(true)}><FiSearch aria-hidden="true" />Find</button>}
          {QUICK.filter(([command]) => !narrow || !["certs", "skills"].includes(command)).map(([command, label, Icon]) => <button key={command} type="button" onClick={() => run(command)}><Icon aria-hidden="true" />{label}</button>)}
        </div>
        <div className="tm-state">
          <button type="button" aria-label="Smaller letters" title="Smaller letters" disabled={!size} onClick={() => grow(-1)}><small>A</small></button>
          <button type="button" aria-label="Larger letters" title="Larger letters" disabled={size === SIZES.length - 1} onClick={() => grow(1)}><big>A</big></button>
          <button type="button" title="Change the style of this window" onClick={() => wear(style === "mac" ? "windows" : "mac")}><FiMonitor aria-hidden="true" />{themeLabel(style)}</button>
          <button type="button" title={unlocked ? "Lock the pages again" : "Open the locked pages with the password"} onClick={() => run(unlocked ? "lock" : "unlock")}><Lock open={unlocked} />{unlocked ? "Open" : "Locked"}</button>
        </div>
      </div>
      {!narrow && !large && ["n", "e", "s", "w", "ne", "se", "sw", "nw"].map((edge) => <i key={edge} className="tm-edge" data-edge={edge} aria-hidden="true" onPointerDown={grab(edge)} />)}
    </div>

    <div className="mg-term-dock">{small && <button type="button" className="mg-term-pill" onClick={() => { setSmall(false); focus(); }}><i aria-hidden="true" />Terminal<span>{tabs.length} {tabs.length === 1 ? "tab" : "tabs"}</span></button>}</div>
    <Finder on={finding && on} map={map} find={find} act={act} unlocked={unlocked} onClose={closeFinder} />
  </section>;
}
