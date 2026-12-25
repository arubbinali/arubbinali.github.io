import React, { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { FiChevronRight, FiClock, FiCornerDownLeft } from "react-icons/fi";
import Lock from "../locks/Lock";
import { current, ghostFor, lit, suggestFor } from "./suggest.mjs";

const askingFor = ({ name }, short) => (short ? "Password:" : `Password for ${name || "the locked pages"}:`);

// The line one types on. The field itself is a real one with see-through letters, so that a click,
// a selection and every keyboard work as usual. What one sees lies right under it: the letters
// with the commands lit up, the grey rest of the line, and the caret.
export default forwardRef(function Prompt({ prompt, ask, state, draft, touch, narrow, on, field, onDraft, onRun, onAnswer, onGiveUp, onPage }, own) {
  const [value, setValue] = useState(draft || ""), [caret, setCaret] = useState([(draft || "").length, (draft || "").length]);
  const [back, setBack] = useState(-1); // how far up in what was typed before
  const [picked, setPicked] = useState(-1), [shut, setShut] = useState(true), [focused, setFocused] = useState(false), [typing, setTyping] = useState(false);
  const typed = useRef(null), typingTimer = useRef(0), wanted = useRef(null), id = useId();
  const all = useMemo(() => (ask || shut ? [] : suggestFor(state, value)), [ask, shut, state, value]);
  // Nothing to say when the line is what the only suggestion would make of it.
  const list = focused && on && !(all.length === 1 && all[0].insert.trimEnd() === value.trimEnd()) ? all : [];
  const atEnd = caret[0] === value.length && caret[1] === value.length;
  const ghost = !ask && atEnd && focused ? (picked >= 0 && list[picked]?.insert.startsWith(value) ? list[picked].insert.slice(value.length) : ghostFor(state, value, all)) : "";

  useEffect(() => () => window.clearTimeout(typingTimer.current), []);
  useEffect(() => { onDraft(ask ? "" : value); }, [ask, value, onDraft]);
  useEffect(() => { setValue((now) => (ask ? "" : now)); if (ask) setCaret([0, 0]); }, [ask]);

  const put = useCallback((text, at = text.length) => { setValue(text); wanted.current = at; setCaret([at, at]); }, []);
  useImperativeHandle(own, () => ({ type: (text) => { put(text); setShut(false); } }), [put]);
  // The letters under the field go along when it scrolls sideways.
  const follow = () => { if (typed.current && field.current) typed.current.style.transform = `translateX(${-field.current.scrollLeft}px)`; };
  useLayoutEffect(() => {
    const node = field.current;
    if (node && wanted.current !== null) { try { node.setSelectionRange(wanted.current, wanted.current); } catch { /* It may be gone already. */ } if (wanted.current === value.length) node.scrollLeft = node.scrollWidth; wanted.current = null; }
    follow();
  });

  const run = (line) => { put(""); setBack(-1); setPicked(-1); setShut(true); if (ask) onAnswer(line); else onRun(line); };
  const take = (one, go) => {
    if (go && !one.more) { run(one.insert); return; }
    put(one.insert); setPicked(-1); setBack(-1); setShut(false);
  };
  const recall = (step) => {
    const { history } = state, next = Math.min(history.length - 1, back + step);
    setPicked(-1); setShut(true);
    if (next < 0) { setBack(-1); put(""); return; }
    setBack(next); put(history[next]);
  };

  const onKeyDown = (event) => {
    if (event.nativeEvent.isComposing) return;
    const { key } = event, ctrl = event.ctrlKey || event.metaKey;
    if (ctrl && key.toLowerCase() === "c") {
      if (caret[0] !== caret[1] || window.getSelection()?.toString()) return;
      event.preventDefault(); onGiveUp(value); put(""); setBack(-1); return;
    }
    if (event.ctrlKey && key.toLowerCase() === "u") { event.preventDefault(); put(value.slice(caret[0]), 0); return; }
    if (key === "Enter") { event.preventDefault(); if (picked >= 0 && list[picked]) take(list[picked], true); else run(value); return; }
    if (key === "Tab") {
      if (event.shiftKey || ask || !value.trim()) return; // on to what comes next on the page
      event.preventDefault();
      if (list.length) take(list[Math.max(0, picked)]); else if (ghost) put(value + ghost); else setShut(false);
      return;
    }
    if (key === "Escape") {
      if (ask) onGiveUp(""); else if (list.length) { setShut(true); setPicked(-1); } else if (value) put(""); else return;
      event.preventDefault(); event.stopPropagation(); return;
    }
    if (key === "PageUp" || key === "PageDown") { event.preventDefault(); onPage(key === "PageUp" ? -1 : 1); return; }
    if (ask) return;
    if ((key === "ArrowRight" || key === "End") && ghost && !event.shiftKey) { event.preventDefault(); put(value + ghost); setShut(false); return; }
    if (key === "ArrowDown") {
      event.preventDefault();
      if (back >= 0) recall(-1); else if (list.length) setPicked((now) => (now + 1 >= list.length ? 0 : now + 1)); else if (value) setShut(false);
      return;
    }
    if (key === "ArrowUp") { event.preventDefault(); if (back < 0 && picked >= 0) setPicked((now) => now - 1); else recall(1); }
  };

  const mark = (event) => setCaret([event.target.selectionStart ?? 0, event.target.selectionEnd ?? 0]);
  const shownPrompt = ask ? askingFor(ask, narrow) : prompt, dots = "•".repeat(value.length), word = current(value), indent = shownPrompt.length + 1 + word.before.length + (word.text.match(/^.*[\s/\\]/)?.[0].length || 0);
  const shown = ask ? dots : value;

  return <div className="tm-line" data-ask={ask ? "" : undefined} data-focused={focused || undefined}>
    {list.length > 0 && !touch && <ul className="tm-suggest" role="listbox" id={`${id}list`} aria-label="Suggestions" style={{ "--at": `${indent}ch` }}>
      {list.map((one, i) => <li key={one.insert} id={`${id}${i}`} role="option" aria-selected={i === picked} data-kind={one.kind} onPointerDown={(event) => event.preventDefault()} onClick={() => { take(one, true); field.current?.focus({ preventScroll: true }); }}>
        {one.kind === "past" ? <FiClock aria-hidden="true" /> : one.kind === "command" || one.kind === "value" ? <FiChevronRight aria-hidden="true" /> : <i aria-hidden="true" />}
        <strong>{one.label}{one.locked && <Lock />}</strong><span>{one.line}</span>{i === Math.max(0, picked) && <kbd aria-hidden="true">{picked >= 0 ? "Enter" : "Tab"}</kbd>}
      </li>)}
    </ul>}
    <label className="tm-prompt" htmlFor={`${id}field`}>{shownPrompt}</label>
    <div className="tm-field">
      <div className="tm-typed" aria-hidden="true" ref={typed}>
        {ask ? dots : lit(value).map(({ text, kind }, i) => <span key={i} className={kind ? `is-${kind}` : undefined}>{text}</span>)}
        {ghost && <span className="tm-ghost">{ghost}</span>}
        {!value && !ask && <span className="tm-ghost tm-hint">{touch ? "Type or tap" : "Type a name, a number or a command"}</span>}
        <span className="tm-before">{shown.slice(0, caret[1])}<i className="tm-caret" data-typing={typing || undefined} data-off={caret[0] !== caret[1] || undefined} /></span>
      </div>
      <input ref={field} id={`${id}field`} type={ask ? "password" : "text"} value={value} spellCheck={false} autoComplete={ask ? "one-time-code" : "off"} autoCorrect="off" autoCapitalize="off" enterKeyHint="go"
        {...(ask && { "data-1p-ignore": "", "data-lpignore": "true", "data-bwignore": "" })} aria-label={ask ? askingFor(ask) : "Command"} aria-describedby={`${id}say`}
        {...(!ask && { role: "combobox", "aria-expanded": list.length > 0, "aria-controls": `${id}list`, "aria-autocomplete": "list", ...(picked >= 0 && { "aria-activedescendant": `${id}${picked}` }) })}
        onChange={(event) => {
          setValue(event.target.value); mark(event); setBack(-1); setPicked(-1); setShut(false); setTyping(true);
          window.clearTimeout(typingTimer.current);
          typingTimer.current = window.setTimeout(() => setTyping(false), 550);
        }}
        onSelect={mark} onKeyUp={mark} onScroll={follow} onKeyDown={onKeyDown} onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); setPicked(-1); }} />
      <span className="tm-say" id={`${id}say`} role="status">{list.length ? `${list.length} suggestions` : ""}</span>
    </div>
    {value && <button type="button" className="tm-go" aria-label="Run" title="Run (Enter)" onPointerDown={(event) => event.preventDefault()} onClick={() => run(value)}><FiCornerDownLeft aria-hidden="true" /></button>}
    {/* On a phone the suggestions are buttons over the keyboard. */}
    {touch && list.length > 0 && <div className="tm-chips" data-lenis-prevent>{list.map((one) => <button key={one.insert} type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => take(one, true)}>{one.label}{one.locked && <Lock />}</button>)}</div>}
  </div>;
});
