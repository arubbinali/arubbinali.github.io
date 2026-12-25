import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FiAward, FiCode, FiFolder, FiHelpCircle, FiMail } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { isLocked } from "../data/locks.mjs";
import Lock from "../locks/Lock";
import { lockAgain, openWith, tryWord, useLocks } from "../locks/locks";
import {
  GUEST, MAX_TABS, VERSION, completionPool, detectBrowser, detectOS, formatUptime, makeSections,
  promptFor, runCommand, suggestFor, tabTitleFor,
} from "../terminal/engine.mjs";

const THEME_KEY = "doaor-terminal-theme";
const HISTORY_KEY = "doaor-terminal-history";
const HISTORY_LIMIT = 50;
const TRIES = 3; // for the password, before one has to ask again
// Shortcuts under the output, so nobody has to know a command to begin.
const QUICK_COMMANDS = [
  { command: "projects", label: "Projects", Icon: FiFolder },
  { command: "certs", label: "Certs", Icon: FiAward },
  { command: "skills", label: "Skills", Icon: FiCode },
  { command: "contact", label: "Contact", Icon: FiMail },
  { command: "help", label: "Help", Icon: FiHelpCircle },
];

// Window glyphs: one 12px grid and one stroke, so they always match in size.
const GLYPHS = {
  minimise: <path d="M1.5 6.5h9" />,
  maximise: <rect x="1.5" y="1.5" width="9" height="9" rx="1.5" />,
  restore: <><rect x="1.5" y="3.5" width="7" height="7" rx="1.5" /><path d="M4 1.5h5A1.5 1.5 0 0 1 10.5 3v5" /></>,
  close: <path d="m1.75 1.75 8.5 8.5m0-8.5-8.5 8.5" />,
  add: <path d="M6 1.5v9M1.5 6h9" />,
};
function Glyph({ name }) {
  return <svg className="mg-term-glyph" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round">{GLYPHS[name]}</svg>;
}

// Commands survive a reload, like a real shell's history file.
function savedHistory() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter((item) => typeof item === "string").slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

function saveHistory(history) {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, HISTORY_LIMIT)));
  } catch {
    // Storage may be blocked; history still works for this session.
  }
}
const NARROW_QUERY = "(max-width: 639px)";

function detectTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === "windows" || saved === "mac") return saved;
  } catch {
    // Storage can be unavailable; fall back to the default.
  }
  return "windows";
}

let entrySeq = 0;
const nextEntry = (item) => ({
  id: `e${(entrySeq += 1)}-${Math.random().toString(36).slice(2, 7)}`,
  ...item,
});

let tabSeq = 0;
function createTab() {
  return {
    id: (tabSeq += 1),
    entries: [nextEntry({ kind: "banner", stamp: new Date() })],
    history: savedHistory(),
    historyIndex: -1,
    value: "",
    caret: 0,
    path: null,
    ask: null, // the page it wants the password for: { name, route, path, tries }
  };
}
const askPrompt = ({ name }) => `Password for ${name || "the locked pages"}: `;

export default function GatewayTerminal({ destinations, onExit, onCloseStart, onNavigate, onMinimizedChange, restoreCount = 0, active: isActive = true }) {
  const navigate = useNavigate();
  const sections = useMemo(() => makeSections(destinations), [destinations]);
  const { open: unlocked } = useLocks();

  const [theme, setTheme] = useState(detectTheme);
  const [tabs, setTabs] = useState(() => [createTab()]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [maximized, setMaximized] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [closing, setClosing] = useState(false);
  const [themeSwitching, setThemeSwitching] = useState(false);
  const [reentering, setReentering] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [newTabId, setNewTabId] = useState(null);
  const [closingIds, setClosingIds] = useState([]);
  const [indicator, setIndicator] = useState({ x: 0, width: 0 });
  const [isNarrow, setIsNarrow] = useState(() => window.matchMedia?.(NARROW_QUERY).matches ?? false);
  const [typing, setTyping] = useState(false);
  const [windowFocused, setWindowFocused] = useState(true);
  const [isTouch] = useState(() => typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches);

  const sectionRef = useRef(null);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const stripRef = useRef(null);
  const tabRefs = useRef([]);
  const typingTimer = useRef(null);
  const closingTimer = useRef(null);
  const tabCloseTimers = useRef(new Set());
  const modeEntries = useRef(0);
  const themeTimer = useRef(null);
  const switchTimer = useRef(null);
  const newTabTimer = useRef(null);
  const lastTabPrefix = useRef("");
  const shortcuts = useRef({});
  const scrollPositions = useRef(new Map());
  const justSwitched = useRef(false);
  const sessionStart = useRef(Date.now());

  const active = tabs[activeIndex] || tabs[0];
  const asking = active.ask, prompt = asking ? askPrompt(asking) : promptFor(theme, active.path);
  const atLimit = tabs.length >= MAX_TABS;
  const suggestion = !asking && active.caret === active.value.length ? suggestFor(active.value, active.history, sections, active.path) : "";

  useEffect(() => () => {
    window.clearTimeout(typingTimer.current);
    window.clearTimeout(closingTimer.current);
    window.clearTimeout(themeTimer.current);
    window.clearTimeout(switchTimer.current);
    window.clearTimeout(newTabTimer.current);
    tabCloseTimers.current.forEach((timer) => window.clearTimeout(timer));
    tabCloseTimers.current.clear();
  }, []);

  const patchActive = (patch) => setTabs((current) => current.map((tab, index) => {
    if (index !== activeIndex) return tab;
    return { ...tab, ...(typeof patch === "function" ? patch(tab) : patch) };
  }));

  const appendEntries = (tabIndex, entries) => setTabs((current) => current.map((tab, index) => (
    index === tabIndex ? { ...tab, entries: [...tab.entries, ...entries.map((item) => (item.id ? item : nextEntry({ ...item, fresh: true })))] } : tab
  )));

  const markTyping = () => {
    setTyping(true);
    window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => setTyping(false), 550);
  };

  const focusInput = () => {
    const input = inputRef.current;
    if (!input) return;
    if (document.activeElement !== input) input.focus({ preventScroll: true });
  };

  // True while the reader is at the end of the output. Once they scroll up,
  // nothing but their own typing or a new command brings them back down.
  const followsOutput = useRef(true);
  const onOutputScroll = () => {
    const scroll = scrollRef.current;
    if (scroll) followsOutput.current = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 40;
  };

  const scrollToBottom = () => {
    const scroll = scrollRef.current;
    if (scroll) scroll.scrollTop = scroll.scrollHeight;
  };

  // Typing returns you to the prompt: if a reader has scrolled up through the
  // output, one keystroke pins the view to the bottom, instantly and once.
  // When the prompt is already visible this changes nothing.
  const pinToBottom = () => {
    const scroll = scrollRef.current;
    if (scroll && scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight > 1) {
      scroll.scrollTop = scroll.scrollHeight;
    }
  };

  const buildEnv = () => ({
    site: window.location.host || "localhost",
    sections: sections.length,
    react: React.version,
    os: detectOS(window.navigator.userAgentData?.platform || window.navigator.platform || "", window.navigator.userAgent || ""),
    browser: detectBrowser(window.navigator.userAgent || ""),
    theme,
    resolution: `${window.innerWidth}x${window.innerHeight}`,
    uptime: formatUptime(Date.now() - sessionStart.current),
  });

  const requestClose = () => {
    // Only the window that asked for the close should proceed. If the user
    // reopened the terminal between pressing the red button and the 200ms
    // close timer, the new window wins: do not tear down the (just-reopened)
    // terminal.
    if (closing) return;
    if (!isActive) return;
    setClosing(true);
    onCloseStart?.();
    window.clearTimeout(closingTimer.current);
    closingTimer.current = window.setTimeout(() => {
      if (!isActive) { setClosing(false); return; }
      onExit?.();
    }, 200);
  };

  const applyTheme = (value) => {
    const next = value === "auto" ? detectTheme() : value;
    try {
      if (value === "auto") window.localStorage.removeItem(THEME_KEY);
      else window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // Storage may be blocked; the theme still changes for this session.
    }
    setThemeSwitching(true);
    setTheme(next);
    window.clearTimeout(themeTimer.current);
    themeTimer.current = window.setTimeout(() => setThemeSwitching(false), 160);
  };

  const toggleMaximize = () => {
    if (isNarrow) return;
    setMaximized((value) => !value);
  };

  // The password is neither shown nor remembered anywhere.
  const answer = (word) => {
    const { route, path, tries, name } = active.ask, key = tryWord(word), more = tries + 1 < TRIES;
    const said = nextEntry({ kind: "secret", text: askPrompt(active.ask) });
    if (!key) {
      patchActive((tab) => ({ entries: [...tab.entries, said, nextEntry({ text: more ? "That is not it. Try again." : "That is not it either. Type unlock to try again.", tone: "error", fresh: true })], value: "", caret: 0, ask: more ? { ...tab.ask, tries: tries + 1 } : null }));
      return;
    }
    openWith(key);
    patchActive((tab) => ({ entries: [...tab.entries, said, nextEntry({ text: route ? `Unlocked. Opening ${name}…` : "Unlocked. All pages are open now.", tone: "hint", fresh: true })], value: "", caret: 0, ask: null, path: path || tab.path }));
    if (route) window.setTimeout(() => goTo(route), 420);
  };

  const run = (raw) => {
    const tab = tabs[activeIndex];
    if (!tab) return;
    if (tab.ask && typeof raw === "string" && raw === tab.value) { answer(raw); return; }
    const trimmed = String(raw ?? "").trim();
    const result = trimmed
      ? runCommand({ theme, path: tab.path, sections, history: tab.history, open: unlocked }, trimmed, { env: buildEnv() })
      : { entries: [], effect: null, patch: null };
    const echo = nextEntry({ kind: "command", input: raw, path: tab.path });
    const fresh = result.entries
      .map((item) => (item.kind === "neofetch" ? nextEntry({ ...item, fresh: true }) : nextEntry({ ...item, fresh: true })));
    const clearing = result.effect && result.effect.type === "clear";
    const entries = clearing ? [] : [...tab.entries, echo, ...fresh];
    const history = trimmed ? [trimmed, ...tab.history.filter((entry) => entry !== trimmed)] : tab.history;
    if (trimmed) saveHistory(history);

    setTabs((current) => current.map((item, index) => (index === activeIndex
      ? { ...item, entries, history, historyIndex: -1, value: "", caret: 0, ask: result.effect?.type === "ask" ? { ...result.effect, tries: 0 } : null, path: result.patch && "path" in result.patch ? result.patch.path : item.path }
      : item)));

    if (!result.effect) return;
    if (result.effect.type === "navigate") goTo(result.effect.route);
    if (result.effect.type === "exit") requestClose();
    if (result.effect.type === "lock") lockAgain();
    if (result.effect.type === "theme") applyTheme(result.effect.value);
  };

  const runSection = (id) => {
    if (minimized) setMinimized(false);
    run(`open ${id}`);
    if (!isTouch) focusInput();
  };

  // Clickable output and the shortcut bar. Touch keeps the keyboard closed.
  const runQuick = (command) => {
    run(command);
    if (!isTouch) focusInput();
  };

  const goTo = (route) => (onNavigate ? onNavigate(route) : navigate(route, { state: { skipIntro: true } }));

  const openTab = () => {
    if (atLimit) {
      appendEntries(activeIndex, [{ text: `maximum of ${MAX_TABS} tabs`, tone: "muted" }]);
      return;
    }
    const tab = createTab();
    setTabs((current) => [...current, tab]);
    setActiveIndex(tabs.length);
    setNewTabId(tab.id);
    window.clearTimeout(newTabTimer.current);
    newTabTimer.current = window.setTimeout(() => setNewTabId(null), 220);
    if (!isTouch) requestAnimationFrame(() => focusInput());
  };

  const closeTab = (index = activeIndex) => {
    if (closing) return;
    if (tabs.length === 1) {
      requestClose();
      return;
    }
    const target = tabs[index];
    if (!target || closingIds.includes(target.id)) return;
    setClosingIds((ids) => [...ids, target.id]);
    const timer = window.setTimeout(() => {
      tabCloseTimers.current.delete(timer);
      setTabs((current) => current.filter((_, position) => position !== index));
      setClosingIds((ids) => ids.filter((id) => id !== target.id));
      setActiveIndex((current) => {
        if (index < current) return current - 1;
        if (index === current) return Math.max(0, Math.min(current, tabs.length - 2));
        return current;
      });
      if (!isTouch) requestAnimationFrame(() => focusInput());
    }, 165);
    tabCloseTimers.current.add(timer);
  };

  const selectTab = (index) => {
    if (index === activeIndex) {
      if (!isTouch) focusInput();
      return;
    }
    if (scrollRef.current) scrollPositions.current.set(active.id, scrollRef.current.scrollTop);
    justSwitched.current = true;
    setActiveIndex(index);
    setSwitching(true);
    window.clearTimeout(switchTimer.current);
    switchTimer.current = window.setTimeout(() => setSwitching(false), 130);
    if (!isTouch) focusInput();
  };

  const handleBodyPointerUp = (event) => {
    if (event.target.closest?.("button, a")) return;
    const selection = window.getSelection();
    if (selection && selection.toString().length) return;
    focusInput();
  };

  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    if (justSwitched.current) {
      justSwitched.current = false;
      const saved = scrollPositions.current.get(active.id);
      scroll.scrollTop = typeof saved === "number" ? saved : scroll.scrollHeight;
    } else {
      scroll.scrollTop = scroll.scrollHeight;
    }
  }, [active.id, active.entries.length, theme, activeIndex]);

  // Keep the caret line visible while typing, without yanking a reader who has
  // scrolled up through the scrollback.
  useEffect(() => {
    if (!active.value) return;
    const scroll = scrollRef.current;
    if (scroll && scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 140) {
      scroll.scrollTop = scroll.scrollHeight;
    }
  }, [active.value]);

  useEffect(() => {
    const onFocus = () => setWindowFocused(true);
    const onBlur = () => setWindowFocused(false);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    return () => { window.removeEventListener("focus", onFocus); window.removeEventListener("blur", onBlur); };
  }, []);

  useEffect(() => {
    if (isTouch || !isActive) return;
    focusInput();
  }, [activeIndex, isTouch, isActive]);

  // Entering Terminal mode replays the window's scale + fade, every time, not
  // only on the first mount — and every entry after the first starts a fresh
  // window: open, normal size, one tab, with no state or timers left over from
  // the previous close. The terminal stays mounted between modes, so a `closing`
  // flag from the last close would otherwise keep the reopened window hidden.
  useEffect(() => {
    if (!isActive) {
      window.clearTimeout(closingTimer.current);
      return undefined;
    }
    if (modeEntries.current > 0) {
      window.clearTimeout(typingTimer.current);
      window.clearTimeout(closingTimer.current);
      window.clearTimeout(themeTimer.current);
      window.clearTimeout(switchTimer.current);
      window.clearTimeout(newTabTimer.current);
      tabCloseTimers.current.forEach((timer) => window.clearTimeout(timer));
      tabCloseTimers.current.clear();
      setClosing(false);
      setMinimized(false);
      setMaximized(false);
      setThemeSwitching(false);
      setSwitching(false);
      setTyping(false);
      setClosingIds([]);
      setNewTabId(null);
      setTabs([createTab()]);
      setActiveIndex(0);
      scrollPositions.current.clear();
      lastTabPrefix.current = "";
      justSwitched.current = false;
    }
    modeEntries.current += 1;
    setReentering(true);
    const timer = window.setTimeout(() => setReentering(false), 240);
    return () => window.clearTimeout(timer);
  }, [isActive]);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const position = Math.min(active.caret, input.value.length);
    if (input.selectionStart === position && input.selectionEnd === position) return;
    try { input.setSelectionRange(position, position); } catch { /* The input may be detached. */ }
  }, [activeIndex, active.value, active.caret]);

  useEffect(() => {
    const query = window.matchMedia?.(NARROW_QUERY);
    const sync = () => setIsNarrow(query ? query.matches : window.innerWidth < 640);
    sync();
    if (!query) {
      window.addEventListener("resize", sync);
      return () => window.removeEventListener("resize", sync);
    }
    query.addEventListener("change", sync);
    window.addEventListener("resize", sync);
    return () => {
      query.removeEventListener("change", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    const root = sectionRef.current;
    if (!viewport || !root) return undefined;
    const sync = () => {
      const follow = followsOutput.current;
      root.style.setProperty("--mg-visual-height", `${viewport.height}px`);
      if (follow) scrollToBottom();
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => { viewport.removeEventListener("resize", sync); viewport.removeEventListener("scroll", sync); };
  }, []);

  useLayoutEffect(() => {
    const strip = stripRef.current;
    const node = tabRefs.current[activeIndex];
    if (!strip || !node) return;
    const stripBox = strip.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    setIndicator({ x: box.left - stripBox.left + strip.scrollLeft, width: box.width });
  }, [activeIndex, tabs.length, theme, isNarrow, newTabId, closingIds]);

  const complete = () => {
    const value = active.value;
    const caret = active.caret;
    const before = value.slice(0, caret);
    const prefixMatch = before.match(/(\S*)$/);
    const prefix = prefixMatch ? prefixMatch[1] : "";
    if (!prefix) return;
    const pool = completionPool(sections, active.path);
    const matches = pool.filter((item) => item.startsWith(prefix));
    if (matches.length === 1) {
      const nextValue = before.slice(0, before.length - prefix.length) + matches[0] + value.slice(caret);
      patchActive({ value: nextValue, caret: before.length - prefix.length + matches[0].length });
      lastTabPrefix.current = "";
      return;
    }
    if (matches.length > 1) {
      if (lastTabPrefix.current === prefix) appendEntries(activeIndex, [{ text: matches.join("  "), tone: "muted" }]);
      lastTabPrefix.current = prefix;
    }
  };

  const onInputKeyDown = (event) => {
    const input = event.currentTarget;

    if (event.ctrlKey && event.key.toLowerCase() === "c") {
      const selection = window.getSelection();
      if (!selection || !selection.toString()) {
        event.preventDefault();
        appendEntries(activeIndex, [{ text: `${prompt}${asking ? "" : active.value}^C`, tone: "muted" }]);
        patchActive({ value: "", caret: 0, ask: null });
      }
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "l") {
      event.preventDefault();
      patchActive({ entries: [] });
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "t") {
      event.preventDefault();
      openTab();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "w") {
      event.preventDefault();
      closeTab();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key === "Tab") {
      event.preventDefault();
      selectTab((activeIndex + 1) % tabs.length);
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      run(active.value);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      if (asking) { event.stopPropagation(); appendEntries(activeIndex, [{ text: `${prompt}cancelled`, tone: "muted" }]); }
      patchActive({ value: "", caret: 0, ask: null });
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      if (!asking) complete();
      return;
    }
    if (asking && (event.key === "ArrowUp" || event.key === "ArrowDown")) { event.preventDefault(); return; }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      if (suggestion && (event.key === "ArrowRight" || event.key === "End")) {
        const value = active.value + suggestion;
        patchActive({ value, caret: value.length });
        return;
      }
      let next = active.caret;
      if (event.key === "ArrowLeft") next = Math.max(0, active.caret - 1);
      if (event.key === "ArrowRight") next = Math.min(active.value.length, active.caret + 1);
      if (event.key === "Home") next = 0;
      if (event.key === "End") next = active.value.length;
      patchActive({ caret: next });
      try { input.setSelectionRange(next, next); } catch { /* The input may be detached. */ }
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!active.history.length) return;
      const next = Math.min(active.historyIndex + 1, active.history.length - 1);
      patchActive({ historyIndex: next, value: active.history[next], caret: active.history[next].length });
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (active.historyIndex <= 0) { patchActive({ historyIndex: -1, value: "", caret: 0 }); return; }
      const next = active.historyIndex - 1;
      patchActive({ historyIndex: next, value: active.history[next], caret: active.history[next].length });
    }
  };

  shortcuts.current = { openTab, closeTab, activeIndex, clear: () => patchActive({ entries: [] }) };

  useEffect(() => {
    const onShortcut = (event) => {
      if (!isActive || minimized) return;
      if (!(event.ctrlKey || event.metaKey || event.altKey)) return;
      if (event.ctrlKey && event.altKey) return;
      const key = event.key.toLowerCase();
      const actions = shortcuts.current;
      if (key === "t") { event.preventDefault(); actions.openTab(); return; }
      if (key === "w") { event.preventDefault(); actions.closeTab(actions.activeIndex); return; }
      if (key === "l") { event.preventDefault(); actions.clear(); }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [isActive, minimized]);

  useEffect(() => { onMinimizedChange?.(minimized); }, [minimized, onMinimizedChange]);
  useEffect(() => { if (restoreCount) setMinimized(false); }, [restoreCount]);

  const renderSegment = (segment, index) => {
    if (segment.run) return <button key={index} type="button" className="mg-term-run" onClick={() => runQuick(segment.run)}>{segment.text}</button>;
    if (segment.route) return <a key={index} className="mg-term-run" href={segment.route} onClick={(event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();
      goTo(segment.route);
    }}>{segment.text}</a>;
    if (segment.href) return <a key={index} className="mg-term-run" href={segment.href} {...(segment.href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}>{segment.text}</a>;
    return <span key={index} className={segment.tone ? `is-${segment.tone}` : undefined}>{segment.text}</span>;
  };

  const renderEntry = (item) => {
    if (item.kind === "banner") {
      return <React.Fragment key={item.id}>
        {theme === "windows" ? <>
          <p className="mg-line">{VERSION}</p>
          <p className="mg-line">(c) doaor. All rights reserved.</p>
        </> : <p className="mg-line">Last login: {item.stamp.toLocaleString()} on ttys000</p>}
        <p className="mg-line is-muted is-welcome is-welcome-end">Type a command, or pick one from the bar below.</p>
      </React.Fragment>;
    }
    if (item.kind === "row") {
      return <div key={item.id} className={`mg-line mg-term-row${item.fresh ? " is-fresh" : ""}`} style={{ "--row-label": `${item.width}ch` }}>
        {item.segments.map((segment, index) => <div key={index}>{renderSegment(segment, 0)}</div>)}
      </div>;
    }
    if (item.segments) {
      return <p key={item.id} className={`mg-line is-${item.tone || "out"}${item.fresh ? " is-fresh" : ""}`}>{item.segments.map(renderSegment)}</p>;
    }
    if (item.kind === "secret") return <p key={item.id} className="mg-line is-cmd">{item.text}</p>;
    if (item.kind === "command") {
      return <p key={item.id} className="mg-line is-cmd">
        <span className="mg-term-prompt">{promptFor(theme, item.path)}</span>{item.input}
      </p>;
    }
    if (item.kind === "neofetch") {
      return <div key={item.id} className={`mg-neofetch${item.fresh ? " is-fresh" : ""}`}>
        <pre className="mg-neofetch-art" aria-hidden="true">{item.art.join("\n")}</pre>
        <div className="mg-neofetch-info">{item.info.map((line, index) => <span key={index}>{line}</span>)}</div>
      </div>;
    }
    return <p key={item.id} className={`mg-line is-${item.tone || "out"}${item.fresh ? " is-fresh" : ""}`}>{item.text || " "}</p>;
  };

  const renderTabs = () => (
    <div
      className="mg-term-tabstrip"
      ref={stripRef}
      role="tablist"
      aria-label="Terminal tabs"
      onDoubleClick={(event) => { if (!event.target.closest("button")) toggleMaximize(); }}
    >
      <span
        className="mg-term-tab-indicator"
        aria-hidden="true"
        style={{ width: `${indicator.width}px`, transform: `translateX(${indicator.x}px)` }}
      />
      {tabs.map((tab, index) => (
        <div
          key={tab.id}
          ref={(node) => { tabRefs.current[index] = node; }}
          className={`mg-term-tab${index === activeIndex ? " is-active" : ""}${tab.id === newTabId ? " is-new" : ""}${closingIds.includes(tab.id) ? " is-closing" : ""}`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={index === activeIndex}
            className="mg-term-tab-button"
            onClick={() => selectTab(index)}
          >
            {theme === "windows" && <span className="mg-term-tab-icon" aria-hidden="true">C:</span>}
            <span className="mg-term-tab-title">{tabTitleFor(theme)}</span>
          </button>
          <button
            type="button"
            className="mg-term-tab-close"
            aria-label="Close tab"
            onClick={(event) => { event.stopPropagation(); closeTab(index); }}
          ><Glyph name="close" /></button>
        </div>
      ))}
      <button
        type="button"
        className={`mg-term-tab-add${atLimit ? " is-disabled" : ""}`}
        aria-label={atLimit ? `Maximum of ${MAX_TABS} tabs` : "New tab"}
        aria-disabled={atLimit}
        onClick={openTab}
      ><Glyph name="add" /></button>
    </div>
  );

  const chrome = theme === "windows" ? (
    <div className="mg-term-winbar" onDoubleClick={(event) => { if (!event.target.closest("button")) toggleMaximize(); }}>
      {renderTabs()}
      <div className="mg-term-controls">
        <button type="button" className="mg-term-control is-min" aria-label="Minimise window" onClick={() => setMinimized(true)}><Glyph name="minimise" /></button>
        {!isNarrow && <button
          type="button"
          className="mg-term-control is-maximize"
          aria-label={maximized ? "Restore window size" : "Maximise window"}
          onClick={toggleMaximize}
        ><Glyph name={maximized ? "restore" : "maximise"} /></button>}
        <button type="button" className="mg-term-control is-close" aria-label="Close terminal" onClick={requestClose}><Glyph name="close" /></button>
      </div>
    </div>
  ) : (
    <>
      <div className="mg-term-macbar" onDoubleClick={(event) => { if (!event.target.closest("button")) toggleMaximize(); }}>
        <div className="mg-term-lights">
          <button type="button" className="mg-light is-close" aria-label="Close window" onClick={requestClose} />
          <button type="button" className="mg-light is-min" aria-label="Minimise window" onClick={() => setMinimized(true)} />
          {!isNarrow && <button
            type="button"
            className={`mg-light is-zoom${maximized ? " is-on" : ""}`}
            aria-label={maximized ? "Restore window size" : "Zoom window"}
            onClick={toggleMaximize}
          />}
        </div>
        <span className="mg-term-mactitle">{`${GUEST} — ${tabTitleFor(theme)} — 80x24`}</span>
        <span className="mg-term-macspacer" aria-hidden="true" />
      </div>
      {renderTabs()}
    </>
  );

// --- Intra-session guard only; never persists across remounts. ---
// If the user opens the terminal, closes it mid-session with the red button,
// and reopens it before leaving the page, only then does the helper suppress
// a second open within ~1.6s. A fresh remount still always opens cleanly:
// Gateway mounts a fresh GatewayTerminal on the next switch.
const reopenLock = useRef(false);
useEffect(() => {
  if (!isActive) { reopenLock.current = false; return; }
  if (!reopenLock.current) { reopenLock.current = true; return; }
  // Second open within the same session: keep the terminal open; do not
  // re-trigger the (already-running) close sequence.
}, [isActive]);

  return (
    <section
      ref={sectionRef}
      className={`mg-term${windowFocused ? "" : " is-blurred"}${minimized ? " is-minimised" : ""}${isActive ? "" : " is-inactive"}`}
      data-theme={theme}
      aria-label="Terminal mode"
      aria-hidden={!isActive}
      inert={!isActive || undefined}
    >
      <div
        className={`mg-terminal${maximized ? " is-max" : ""}${themeSwitching ? " is-theme-switching" : ""}${closing ? " is-closing" : ""}${minimized ? " is-minimized" : ""}${reentering ? " is-reentering" : ""}`}
        inert={minimized || closing}
      >
        {chrome}

        <div className={`mg-term-swap${switching ? " is-switching" : ""}`}>
          <div className="mg-term-scroll" ref={scrollRef} data-lenis-prevent onScroll={onOutputScroll} onPointerUp={handleBodyPointerUp}>
            <div className="mg-term-log" role="log" aria-live="polite">
              {active.entries.map(renderEntry)}
            </div>
            <div className="mg-term-line is-prompt" aria-hidden="true">
              <span className="mg-term-prompt">{prompt}</span>
              <span className="mg-term-typed">
                {asking ? "•".repeat(active.caret) : active.value.slice(0, active.caret)}
                <span className={`mg-caret${typing ? " is-typing" : ""}${windowFocused ? "" : " is-inactive"}`} />
                {asking ? "•".repeat(active.value.length - active.caret) : active.value.slice(active.caret)}
                {suggestion && <span className="mg-term-ghost">{suggestion}</span>}
              </span>
            </div>
          </div>
          {/* The real input stays outside the scrolling output, at the prompt
              line, so the browser never scrolls the scrollback to reach it. */}
          <form className="mg-term-form" onSubmit={(event) => event.preventDefault()}>
            <input
              ref={inputRef}
              className="mg-term-input"
              type={asking ? "password" : "text"}
              {...(asking && { "data-1p-ignore": "", "data-lpignore": "true", "data-bwignore": "" })}
              value={active.value}
              onChange={(event) => {
                const value = event.target.value;
                const caret = event.target.selectionStart ?? value.length;
                lastTabPrefix.current = "";
                patchActive({ value, caret });
                markTyping();
                pinToBottom();
              }}
              onKeyDown={(event) => {
                if (event.key === "PageUp" || event.key === "PageDown") {
                  event.preventDefault();
                  scrollRef.current?.scrollBy({ top: (event.key === "PageUp" ? -0.85 : 0.85) * scrollRef.current.clientHeight, behavior: "smooth" });
                  return;
                }
                onInputKeyDown(event);
                // Only keys that edit or recall a command return to the prompt.
                const edits = (event.key.length === 1 && !event.ctrlKey && !event.metaKey) || ["Enter", "Backspace", "Delete", "Tab", "ArrowUp", "ArrowDown"].includes(event.key);
                if (edits) pinToBottom();
              }}
              aria-label={asking ? prompt : "Terminal input"}
              autoComplete={asking ? "one-time-code" : "off"}
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
            />
          </form>
        </div>

        <div className="mg-term-quick" role="group" aria-label="Quick commands" data-lenis-prevent>
          {QUICK_COMMANDS.map(({ command, label, Icon }) => <button key={command} type="button" onClick={() => runQuick(command)}><Icon aria-hidden="true" />{label}</button>)}
          <span className="mg-term-keys" aria-hidden="true"><kbd>Tab</kbd> complete <kbd>↑</kbd> history</span>
        </div>
      </div>

      <div className="mg-term-dock">
        <nav className="mg-term-links" aria-label="Sections">
          {sections.map((section) => (
            <button key={section.id} type="button" className="mg-term-link" onClick={() => runSection(section.id)}>
              {section.label}{isLocked(section.id) && <Lock open={unlocked} label={unlocked ? undefined : "locked"} />}
            </button>
          ))}
        </nav>

        {minimized && !closing && <button
          type="button"
          className="mg-term-pill"
          onClick={() => {
            setMinimized(false);
            if (!isTouch) requestAnimationFrame(() => focusInput());
          }}
        >
          <span className="mg-term-pill-dot" aria-hidden="true" />
          {tabTitleFor(theme)}
          <span className="mg-term-pill-count">{tabs.length} {tabs.length === 1 ? "tab" : "tabs"}</span>
        </button>}
      </div>
    </section>
  );
}
