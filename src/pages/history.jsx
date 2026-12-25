import React, { useEffect, useMemo, useRef, useState } from "react";
import { FiArrowUpRight, FiSearch } from "react-icons/fi";
import { PageFoot, PageHead, PageTree, usePlace, useRise } from "../components/Page";
import Veil, { Over } from "../components/Veil";
import { REPOS } from "../data/repos.mjs";
import { CHANGES, MONTHS } from "../generated/history";
import DustText from "../components/DustText";
import "./history.css";

const long = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const short = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });
const when = (month) => new Date(`${month}-01T00:00:00Z`);
const TOTAL = MONTHS.reduce((sum, [, many]) => sum + many, 0), MOST = Math.max(1, ...MONTHS.map(([, many]) => many));
const KINDS = { feat: "New", fix: "Fix", docs: "Docs", deploy: "Published", perf: "Speed", style: "Look", tweak: "Look", tidy: "Clean-up", refactor: "Clean-up", chore: "Clean-up", test: "Test", build: "Build", security: "Security" };

// "fix: the search closes" is a Fix, and says "The search closes".
const ALL = CHANGES.map(([hash, date, text]) => {
  const [, kind, rest] = text.match(/^([a-z]+)(?:\([^)]*\))?!?:\s+(.+)$/i) || [], name = KINDS[kind?.toLowerCase()], line = name ? rest : text;
  return { hash, date, month: date.slice(0, 7), day: Number(date.slice(8, 10)), kind: name || "", text: line[0].toUpperCase() + line.slice(1) };
});

// Every month since the first change, as a row of bars.
function Months() {
  const [at, setAt] = useState(null);
  const [month, many] = MONTHS[at] || [];
  return <figure className="months" onPointerLeave={() => setAt(null)}>
    <div className="months-bars" role="img" aria-label={`Changes in each month, from ${long.format(when(MONTHS[0][0]))} to ${long.format(when(MONTHS.at(-1)[0]))}. The most were ${MOST}.`}>
      {MONTHS.map(([name, count], i) => <i key={name} style={{ "--high": Math.sqrt(count / MOST), "--i": i }} data-at={i === at || undefined} data-none={!count || undefined} data-year={i === 0 || name.endsWith("-01") ? name.slice(0, 4) : undefined} onPointerEnter={() => setAt(i)} />)}
    </div>
    <figcaption>{month ? <><b>{many.toLocaleString("en")}</b> {many === 1 ? "change" : "changes"} in {long.format(when(month))}</> : <><b>{TOTAL.toLocaleString("en")}</b> changes since {long.format(when(MONTHS[0][0]))}</>}</figcaption>
  </figure>;
}

export default function History() {
  const page = useRef(null), [words, setWords] = useState(""), [at, setAt] = useState(false); // `at`: somebody is searching
  const wanted = words.trim().toLowerCase();
  const groups = useMemo(() => {
    const by = new Map();
    for (const one of ALL) {
      if (wanted && !`${one.text} ${one.kind} ${one.hash}`.toLowerCase().includes(wanted)) continue;
      if (!by.has(one.month)) by.set(one.month, []);
      by.get(one.month).push(one);
    }
    return [...by];
  }, [wanted]);
  const tree = useMemo(() => groups.map(([month]) => ({ id: `in-${month}`, name: short.format(when(month)) })), [groups]);
  useRise(page);
  usePlace();
  useEffect(() => { document.title = "Commit history | doaor"; }, []);

  return <main className="page history" id="top" ref={page}>
    <PageHead title="Commit history">Every published change to this site, dated in UTC. Each one leads to its exact code on GitHub.</PageHead>
    <div className="page-body">
      <PageTree name="Months" items={tree} />
      <div className="page-parts">
        <div data-rise=""><Months /></div>
        <div className="history-changes" data-on={at || undefined} onFocus={(event) => { if (event.target.type === "search") setAt(true); }} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget) && document.hasFocus()) setAt(false); }}>
        <label className="history-filter" data-rise=""><FiSearch aria-hidden="true" /><input type="search" value={words} onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); if (words) setWords(""); else event.currentTarget.blur(); } }} onChange={(event) => setWords(event.target.value)} placeholder="Filter the changes" aria-label="Filter the changes" /><span role="status">{wanted ? `${groups.reduce((sum, [, list]) => sum + list.length, 0)} found` : ""}</span></label>
        {groups.map(([month, list]) => <section key={month} id={`in-${month}`} className="history-month">
          <DustText>{long.format(when(month))}</DustText>
          <ol>{list.map((one) => <li key={one.hash}><a href={`${REPOS.portfolio.url}/commit/${one.hash}`} target="_blank" rel="noreferrer">
            <time dateTime={`${one.date}Z`}>{one.day}</time><strong>{one.text}</strong><span>{one.kind}</span><code>{one.hash}</code><FiArrowUpRight aria-hidden="true" />
          </a></li>)}</ol>
        </section>)}
        {!groups.length && <p className="history-none">No change says that.</p>}
        </div>
        <p className="history-none">Most of the early changes were published without a word about them. They are in the bars above.</p>
      </div>
    </div>
    <PageFoot />
    {/* The header lies above the page, so it has a veil of its own. */}
    <Veil on={at} free onPress={() => document.activeElement?.blur()} />
    <Over><Veil on={at} free className="is-header" onPress={() => document.activeElement?.blur()} /></Over>
  </main>;
}
