import React, { useEffect, useMemo, useRef, useState } from "react";
import { FiChevronRight, FiSearch, FiX } from "react-icons/fi";
import Veil, { Over, useStay } from "../components/Veil";
import { FIRST } from "../data/find.mjs";
import Lock from "../locks/Lock";
import { COMMANDS } from "./engine.mjs";
import { pageAt } from "./map.mjs";

// Pages and commands in one list: names that begin with the word first.
function foundFor(words, find) {
  const wanted = words.trim().toLowerCase();
  if (!wanted) return FIRST;
  const pages = find(wanted).slice(0, 9), near = (one) => (one.name.toLowerCase().startsWith(wanted) ? 0 : 1);
  const commands = COMMANDS.filter((one) => one.name.startsWith(wanted) || one.also?.some((name) => name.startsWith(wanted)) || (wanted.length > 2 && one.line.toLowerCase().includes(wanted))).slice(0, 4).map((one) => ({ command: one, name: one.name, line: one.line, where: "Command" }));
  return [...pages.filter((one) => !near(one)), ...commands.filter((one) => !near(one)), ...pages.filter(near), ...commands.filter(near)].slice(0, 10);
}

// Finds any page, project, text or command from one field. Everything else goes out of focus.
export default function Finder({ on, map, find, act, unlocked, onClose }) {
  const state = useStay(on, 280), [words, setWords] = useState(""), [at, setAt] = useState(0), box = useRef(null), field = useRef(null), list = useRef(null);
  const found = useMemo(() => (state ? foundFor(words, find) : []), [state, words, find]);
  useEffect(() => { if (on) { setWords(""); setAt(0); field.current?.focus({ preventScroll: true }); } }, [on]);
  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: "nearest" }); }, [at]);

  const pick = (one) => {
    onClose();
    if (!one) return;
    if (one.command) { if (one.command.needs || one.command.takes) act.type(`${one.name} `); else act.run(one.name); return; }
    act.run(`open ${one.href.includes("?") ? one.href : pageAt(map, one.href)?.path || one.href}`);
  };
  const keys = (event) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (words) { setWords(""); setAt(0); field.current?.focus(); } else onClose(); return; }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); if (found.length) setAt((now) => (now + (event.key === "ArrowDown" ? 1 : -1) + found.length) % found.length); return; }
    if (event.key === "Enter") { event.preventDefault(); pick(found[at]); }
  };

  return <Over>
    <Veil on={on} keep={box} className="is-search" onPress={onClose} />
    {state && <div className="tm-finder" ref={box} data-state={state} role="dialog" aria-modal="true" aria-label="Find anything" onKeyDown={keys}>
      <div className="tm-finder-bar">
        <FiSearch aria-hidden="true" />
        <input ref={field} type="search" value={words} placeholder="Find anything" aria-label="Find a page, a project or a command" autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="go"
          role="combobox" aria-expanded="true" aria-controls="tm-found" aria-activedescendant={found[at] ? `tm-found-${at}` : undefined} onChange={(event) => { setWords(event.target.value); setAt(0); }} />
        <button type="button" onClick={onClose} aria-label="Close"><kbd aria-hidden="true">Esc</kbd><FiX aria-hidden="true" /></button>
      </div>
      <ul ref={list} id="tm-found" role="listbox" aria-label="Found" data-lenis-prevent>
        {found.map((one, i) => <li key={(one.href || "") + one.name} id={`tm-found-${i}`} role="option" aria-selected={i === at} style={{ "--i": i }} onPointerMove={() => { if (i !== at) setAt(i); }} onClick={() => pick(one)}>
          {one.command ? <FiChevronRight aria-hidden="true" /> : <i aria-hidden="true" />}
          <strong>{one.name}{one.locked && <Lock open={unlocked} label={unlocked ? undefined : "locked"} />}</strong>{(one.line || one.text) && <em>{one.line || one.text}</em>}<span>{one.where}</span>
        </li>)}
      </ul>
      {!found.length && <p>Nothing on this site matches that.</p>}
    </div>}
  </Over>;
}
