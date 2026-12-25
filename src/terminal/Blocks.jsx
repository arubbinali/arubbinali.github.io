import React, { memo, useEffect, useRef, useState } from "react";
import { FiCheck, FiCopy, FiRotateCw } from "react-icons/fi";
import Lock from "../locks/Lock";
import { useLocks } from "../locks/locks";
import DustWord from "./DustWord";
import Visits from "./Visits";
import { linesOf } from "./engine.mjs";

const NAMES = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const isOut = (href) => href.startsWith("http");
const plainClick = (event) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

// A word one can press: it runs a command, which for a page is a real link too, or leads out.
function Press({ part, act, className = "tm-press" }) {
  if (part.href) return <a className={className} href={part.href} {...(isOut(part.href) ? { target: "_blank", rel: "noreferrer" } : {})}>{part.text ?? part.label}</a>;
  if (part.run && part.route) return <a className={className} href={part.route} onClick={(event) => { if (!plainClick(event)) return; event.preventDefault(); act.run(part.run); }}>{part.text ?? part.label}</a>;
  if (part.run) return <button type="button" className={className} onClick={() => act.run(part.run)}>{part.text ?? part.label}</button>;
  return <span className={part.tone ? `is-${part.tone}` : undefined}>{part.text}</span>;
}

const Locked = () => { const { open } = useLocks(); return <Lock open={open} label={open ? undefined : "locked"} />; };

function Item({ entry, act }) {
  return <div className="tm-item" data-press={entry.run ? "" : undefined} data-n={entry.n ? "" : undefined} style={{ "--label": `${Math.min(entry.width || 0, 48)}ch` }}>
    {entry.n > 0 && <span className="tm-n">{entry.n}</span>}
    <span className="tm-label">{entry.run ? <Press part={entry} act={act} className="tm-whole" /> : entry.label}{entry.locked && <Locked />}</span>
    <span className="tm-meta">{entry.strong && <b>{entry.strong}</b>}{entry.meta}{entry.line && <em>{entry.line}</em>}{entry.link && <Press part={entry.link} act={act} className="tm-press tm-link" />}</span>
  </div>;
}

export function Entry({ entry, act }) {
  if (entry.kind === "item") return <Item entry={entry} act={act} />;
  if (entry.kind === "row") return <div className="tm-row" style={{ "--label": `${entry.width}ch` }}><span className="is-dim">{entry.segments[0].text}</span><span><Press part={entry.segments[1]} act={act} /></span></div>;
  if (entry.kind === "flow") return <div className="tm-flow"><h4>{entry.title}</h4><p>{entry.segments.map((part) => <Press key={part.text} part={part} act={act} />)}</p></div>;
  if (entry.kind === "sheet") return <div className="tm-sheet">{entry.groups.map(({ title, rows }) => <section key={title}><h4>{title}</h4>{rows.map((row) => <div key={row.label} className="tm-help"><button type="button" className="tm-whole" onClick={() => act.run(row.run)}>{row.label}</button><span>{row.line}</span></div>)}</section>)}</div>;
  if (entry.kind === "card") return <div className="tm-card"><div className="tm-card-word"><DustWord /></div><dl>{entry.info.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div>;
  if (entry.kind === "month") return <table className="tm-month"><caption>{entry.title}</caption><thead><tr>{NAMES.map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
    <tbody>{entry.rows.map((days, i) => <tr key={i}>{NAMES.map((name, j) => <td key={name} data-today={(days[j] && days[j] === entry.today) || undefined}>{days[j] || ""}</td>)}</tr>)}</tbody></table>;
  if (entry.kind === "visits") return <Visits entry={entry} />;
  return <p className={`tm-text is-${entry.tone || "out"}`}>{entry.segments ? entry.segments.map((part, i) => <Press key={i} part={part} act={act} />) : entry.text || " "}</p>;
}

// Copies, and says so for a moment.
function CopyButton({ take }) {
  const [done, setDone] = useState(false), wait = useRef(0);
  useEffect(() => () => window.clearTimeout(wait.current), []);
  return <button type="button" aria-label={done ? "Copied" : "Copy this output"} title={done ? "Copied" : "Copy"} data-done={done || undefined} onClick={async () => {
    if (!(await take())) return;
    setDone(true);
    window.clearTimeout(wait.current);
    wait.current = window.setTimeout(() => setDone(false), 1400);
  }}>{done ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />}</button>;
}

// One command with everything it said. It can be copied, and run once more.
export const Block = memo(function Block({ block, act }) {
  const take = () => act.copy(block.entries.flatMap(linesOf).join("\n"));
  return <article className="tm-block">
    <header className="tm-head"><p><span className="tm-prompt">{block.prompt}</span> <span className="tm-ran">{block.input}</span></p>
      {!block.secret && <span className="tm-tools">{block.entries.length > 0 && <CopyButton take={take} />}<button type="button" aria-label={`Run ${block.input} again`} title="Run again" onClick={() => act.run(block.input)}><FiRotateCw aria-hidden="true" /></button></span>}</header>
    {block.entries.map((entry, i) => <Entry key={i} entry={entry} act={act} />)}
  </article>;
});

// What a new tab begins with: the word, and where one can go from here.
export const Hello = memo(function Hello({ block, act, on }) {
  return <article className="tm-hello">
    <div className="tm-word"><DustWord on={on} /></div>
    <h3>Where to?</h3>
    <div className="tm-list">{block.entries.map((entry) => <Item key={entry.label} entry={entry} act={act} />)}</div>
    <p className="tm-text is-dim">Pick one, or type its number. <button type="button" className="tm-press" onClick={() => act.run("help")}>help</button> shows everything there is.</p>
  </article>;
});
