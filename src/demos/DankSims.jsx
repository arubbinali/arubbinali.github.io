import React, { useMemo, useRef, useState } from "react";
import { amount, brief, fight, lottery, often } from "./dankOdds";
import "./demos.css";

const MOST_ROUNDS = 10_000;
const SIMS = {
  lottery: {
    play: lottery, bet: "Stake", fields: [["cash", "Starting cash", "10B"], ["stake", "Stake per round", "100M"], ["least", "Smallest pot", "800M"], ["most", "Largest pot", "5B"], ["rounds", "Rounds", "1000"]],
    wrong: ({ stake, least, most }) => (least > most ? "The smallest pot is larger than the largest one." : stake > least ? "Your stake is larger than the smallest pot." : ""),
  },
  fight: { play: fight, bet: "Bet", fields: [["cash", "Starting cash", "1B"], ["percent", "Base bet in %", "5"], ["rounds", "Rounds", "1000"]], wrong: ({ percent }) => (percent > 100 ? "You can't bet more than everything." : "") },
};
const whole = (value) => Math.round(value).toLocaleString("en").replace("-", "−");
const signed = (value) => `${value > 0 ? "+" : ""}${brief(value)}`;

// What you have after every round, as one line. The dashed one is what you began with.
function Balance({ start, played, name }) {
  const [at, setAt] = useState(null), area = useRef(null);
  const values = useMemo(() => [start, ...played.map((one) => one.now)], [start, played]);
  const low = Math.min(...values), high = Math.max(...values), room = (high - low || 1) * .06, bottom = low - room, top = high + room;
  const y = (value) => 100 - ((value - bottom) / (top - bottom)) * 100, last = values.length - 1;
  const step = Math.max(1, Math.floor(last / 900));
  const path = useMemo(() => values.reduce((line, value, i) => (i % step && i !== last ? line : `${line}${i ? "L" : "M"}${(i / last) * 1000} ${y(value).toFixed(2)}`), ""), [values]); // eslint-disable-line react-hooks/exhaustive-deps
  const point = (event) => { const box = area.current.getBoundingClientRect(); setAt(Math.round(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * last)); };
  const key = (event) => { const by = { ArrowLeft: -1, ArrowRight: 1, PageDown: -last / 10, PageUp: last / 10, Home: -last, End: last }[event.key]; if (by) { event.preventDefault(); setAt((now) => Math.round(Math.min(last, Math.max(0, (now ?? last) + by)))); } };
  const now = at === null ? null : values[at];
  return <figure className="sim-chart">
    <div className="sim-plot" ref={area} tabIndex="0" role="slider" aria-label={`${name}: your cash after every round`} aria-valuemin="0" aria-valuemax={last} aria-valuenow={at ?? last} aria-valuetext={`After round ${at ?? last}: ${whole(values[at ?? last])}`}
      onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path className="sim-start" d={`M0 ${y(start)}H1000`} /><path className="sim-line" key={path} d={path} /></svg>
      <span className="sim-tag" style={{ top: `${y(start)}%` }} data-under={y(start) < 16 || undefined}>Start {brief(start)}</span>
      {at !== null && <><i className="sim-cross" style={{ left: `${(at / last) * 100}%` }} /><i className="sim-dot" style={{ left: `${(at / last) * 100}%`, top: `${y(now)}%` }} />
        <output className="sim-tip" style={{ left: `${(at / last) * 100}%` }} data-side={at > last / 2 ? "left" : "right"}><b>{whole(now)}</b>{at ? `Round ${at.toLocaleString("en")}${played[at - 1].won ? ", won" : ", lost"}` : "Before the first round"}</output></>}
    </div>
    <figcaption><span>Round 1</span><span>Round {last.toLocaleString("en")}</span></figcaption>
  </figure>;
}

function Rounds({ played, bet }) {
  return <div className="demo-table-scroll" data-lenis-prevent tabIndex="0" role="region" aria-label="Every round"><table>
    <thead><tr>{["Round", bet, "Chance", "Result", "Change", "Your cash"].map((name) => <th key={name}>{name}</th>)}</tr></thead>
    <tbody>{played.slice(0, 1000).map((one, i) => <tr key={i}><td>{i + 1}</td><td>{whole(one.bet)}</td><td>{(one.chance * 100).toFixed(1)}%</td><td>{one.won ? "Won" : "Lost"}</td><td>{one.change > 0 ? "+" : ""}{whole(one.change)}</td><td>{whole(one.now)}</td></tr>)}</tbody>
  </table></div>;
}

// One of the two simulators, with its rules as in Python.
export default function DankSim({ kind }) {
  const { play, fields, bet, wrong } = SIMS[kind], name = kind === "lottery" ? "Lottery" : "Fight betting";
  const [typed, setTyped] = useState(() => Object.fromEntries(fields.map(([id, , first]) => [id, first])));
  const [error, setError] = useState(""), [view, setView] = useState("chart"), [many, setMany] = useState(null);
  const [run, setRun] = useState(null);
  // The first run waits for the browser: the pages written ahead of time hold no made-up numbers.
  const first = useRef(null);
  React.useEffect(() => { first.current ||= read(); if (first.current) setRun({ start: first.current.cash, ...play(first.current) }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function read() {
    const options = Object.fromEntries(fields.map(([id]) => [id, amount(typed[id])])), bad = fields.find(([id]) => !(options[id] > 0));
    const problem = bad ? `${bad[1]} should be a number, like ${bad[2]}.` : options.rounds > MOST_ROUNDS ? `Up to ${MOST_ROUNDS.toLocaleString("en")} rounds here.` : wrong(options);
    setError(problem);
    return problem ? null : { ...options, rounds: Math.floor(options.rounds) || 1 };
  }
  const once = (event) => { event?.preventDefault(); const options = read(); if (options) setRun({ start: options.cash, ...play(options) }); };
  const again = () => { const options = read(); if (options) setMany({ ...often(play, options), start: options.cash }); };

  const end = run?.played.at(-1).now;
  return <div className="demo-app sim">
    <form onSubmit={once} noValidate>
      <div className="sim-fields">{fields.map(([id, label]) => <label key={id}><span className="demo-label">{label}</span><input value={typed[id]} onChange={(event) => setTyped({ ...typed, [id]: event.target.value })} autoComplete="off" spellCheck="false" /></label>)}</div>
      <div className="demo-toolbar"><button type="submit">Run it</button><button type="button" className="is-quiet" onClick={again}>Run it 1,000 times</button>
        <span className="choice" role="group" aria-label="Show as">{[["chart", "Chart"], ["table", "Table"]].map(([id, label]) => <button type="button" key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}</span></div>
    </form>
    {error && <p className="demo-error" role="alert">{error}</p>}
    {run ? (view === "chart" ? <Balance start={run.start} played={run.played} name={name} /> : <Rounds played={run.played} bet={bet} />) : <div className="sim-wait" />}
    <dl className="sim-facts" aria-live="polite">
      <div><dt>Rounds won</dt><dd>{run ? `${run.wins.toLocaleString("en")} of ${run.played.length.toLocaleString("en")}` : "–"}</dd></div>
      <div><dt>Highest</dt><dd>{run ? brief(run.top) : "–"}</dd></div>
      <div><dt>At the end</dt><dd>{run ? brief(end) : "–"}</dd></div>
      <div><dt>Profit or loss</dt><dd>{run ? signed(end - run.start) : "–"}</dd></div>
    </dl>
    <p className="demo-note" aria-live="polite">{many ? <><b>{(many.profit * 100).toLocaleString("en", { maximumFractionDigits: 1 })}%</b> of 1,000 runs ended in profit. The one in the middle ended with {brief(many.middle)}.</> : kind === "lottery" ? "Every ticket is worth 75% of its price, because the bot keeps the rest." : "The odds are my own model, not the bot's real ones."}</p>
  </div>;
}
