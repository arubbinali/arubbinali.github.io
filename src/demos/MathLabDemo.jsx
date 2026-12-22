import React, { useEffect, useRef, useState } from "react";
import { formatRoot, polynomialRoots } from "./polynomial";

// Menu tree and labels follow the original Tkinter app.
const SCREENS = {
  main: { title: "MathLab GUI", links: ["docs", "applications", "credits"] },
  docs: { title: "Documentation", parent: "main" },
  credits: { title: "Credits", parent: "main" },
  applications: { title: "Applications", parent: "main", links: ["math", "time", "other"] },
  math: { title: "Math", parent: "applications", links: ["calculator", "polynomials", "converter"] },
  time: { title: "Time", parent: "applications", links: ["clock", "timer", "stopwatch"] },
  other: { title: "Other", parent: "applications", links: ["notepad", "form"] },
  polynomials: { title: "Polynomials", parent: "math", links: ["quadratic", "cubic", "quartic"] },
  calculator: { title: "Calculator", parent: "math" },
  converter: { title: "Digital Storage Converter", parent: "math" },
  quadratic: { title: "Quadratic Equation", parent: "polynomials", degree: 2, equation: "ax² + bx + c = 0" },
  cubic: { title: "Cubic Equation", parent: "polynomials", degree: 3, equation: "ax³ + bx² + cx + d = 0" },
  quartic: { title: "Quartic Equation", parent: "polynomials", degree: 4, equation: "ax⁴ + bx³ + cx² + dx + e = 0" },
  clock: { title: "Clock", parent: "time" },
  timer: { title: "Timer", parent: "time" },
  stopwatch: { title: "Stopwatch", parent: "time" },
  notepad: { title: "Notepad", parent: "other" },
  form: { title: "Student Form", parent: "other" },
};

const pathTo = (id) => { const names = []; for (let at = id; at; at = SCREENS[at].parent) names.unshift(at === "main" ? "MAIN" : SCREENS[at].title); return names.join(" → "); };
const pad = (value) => String(value).padStart(2, "0");
const tidy = (value) => String(Number(value.toPrecision(12)));

function Calculator() {
  const [display, setDisplay] = useState("");
  const [stored, setStored] = useState(null);
  const [fresh, setFresh] = useState(false);
  const digit = (key) => { setDisplay((now) => { const base = fresh || now === "Error" ? "" : now; return key === "." && base.includes(".") ? base : base + key; }); setFresh(false); };
  const work = (left, sign, right) => sign === "+" ? left + right : sign === "-" ? left - right : sign === "×" ? left * right : right === 0 ? null : left / right;
  const settle = () => { const answer = work(stored.value, stored.sign, Number(display)); return answer === null ? "Error" : tidy(answer); };
  const operate = (sign) => {
    if (display === "" || display === "Error") return;
    const value = stored && !fresh ? settle() : display;
    setDisplay(value); setFresh(true);
    setStored(value === "Error" ? null : { value: Number(value), sign });
  };
  const equals = () => { if (!stored || display === "" || display === "Error") return; setDisplay(settle()); setStored(null); setFresh(true); };
  return <div className="ml-calc">
    <output aria-live="polite">{display || "0"}</output>
    <button type="button" className="is-op is-wide" onClick={() => { setDisplay(""); setStored(null); }}>C</button>
    <button type="button" className="is-op is-wide" aria-label="Backspace" onClick={() => setDisplay((now) => now === "Error" ? "" : now.slice(0, -1))}>⌫</button>
    {["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "-", "0", ".", "=", "+"].map((key) => <button type="button" key={key} className={/[\d.]/.test(key) ? "" : "is-op"} onClick={() => key === "=" ? equals() : /[\d.]/.test(key) ? digit(key) : operate(key)}>{key}</button>)}
  </div>;
}

function Polynomial({ degree, equation }) {
  const letters = "abcde".slice(0, degree + 1).split("");
  const [values, setValues] = useState({});
  const [answer, setAnswer] = useState(null);
  const solve = (event) => {
    event.preventDefault();
    const numbers = letters.map((letter) => (values[letter] || "").trim() === "" ? NaN : Number(values[letter]));
    if (numbers.some((number) => !Number.isFinite(number))) { setAnswer({ error: "Invalid input" }); return; }
    try { setAnswer({ roots: [...new Set(polynomialRoots(numbers).map(formatRoot))].join(",  ") }); } catch (error) { setAnswer({ error: error.message }); }
  };
  return <form className="ml-fields" onSubmit={solve}>
    <p className="ml-equation">{equation}</p>
    {letters.map((letter) => <label key={letter}><span>Value of {letter}:</span><input inputMode="text" autoComplete="off" value={values[letter] || ""} onChange={(event) => setValues({ ...values, [letter]: event.target.value })} /></label>)}
    <div className="ml-actions"><button type="submit">Submit</button><button type="button" onClick={() => { setValues({}); setAnswer(null); }}>Clear</button></div>
    <p className="ml-answer" role="status">{answer && (answer.error ? <b>Error: {answer.error}</b> : <><span>Roots of x: </span>{answer.roots}</>)}</p>
  </form>;
}

const UNITS = { Bit: 1, Byte: 8, Kilobyte: 8e3, Megabyte: 8e6, Gigabyte: 8e9, Terabyte: 8e12 };
function Converter() {
  const [amount, setAmount] = useState("1");
  const [from, setFrom] = useState("Gigabyte");
  const [to, setTo] = useState("Megabyte");
  const number = amount.trim() === "" ? NaN : Number(amount);
  const options = Object.keys(UNITS).map((name) => <option key={name}>{name}</option>);
  return <div className="ml-convert">
    <label><span>Amount</span><input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
    <label><span>From</span><select value={from} onChange={(event) => setFrom(event.target.value)}>{options}</select></label>
    <label><span>To</span><select value={to} onChange={(event) => setTo(event.target.value)}>{options}</select></label>
    <p className="ml-answer" role="status">{Number.isFinite(number) ? <>{amount} {from.toLowerCase()} <span>=</span> {tidy(number * UNITS[from] / UNITS[to])} {to.toLowerCase()}</> : <b>Enter a number</b>}</p>
  </div>;
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 1000); return () => window.clearInterval(timer); }, []);
  return <p className="ml-digits">{now.toLocaleTimeString("en-US", { hour12: true })}</p>;
}

function Stopwatch() {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const base = useRef(0);
  useEffect(() => {
    if (!running) return undefined;
    const started = performance.now() - base.current;
    const timer = window.setInterval(() => { base.current = performance.now() - started; setElapsed(base.current); }, 40);
    return () => window.clearInterval(timer);
  }, [running]);
  return <><p className="ml-digits">{pad(Math.floor(elapsed / 60000))}:{pad(Math.floor(elapsed / 1000) % 60)}:{pad(Math.floor(elapsed / 10) % 100)}</p>
    <div className="ml-actions"><button type="button" onClick={() => setRunning((now) => !now)}>{running ? "Stop" : "Start"}</button><button type="button" disabled={!elapsed} onClick={() => { setRunning(false); base.current = 0; setElapsed(0); }}>Reset</button></div></>;
}

function Timer() {
  const [parts, setParts] = useState({ h: "0", m: "0", s: "10" });
  const [left, setLeft] = useState(null);
  const [running, setRunning] = useState(false);
  const endRef = useRef(0);
  useEffect(() => {
    if (!running) return undefined;
    const timer = window.setInterval(() => {
      const next = Math.max(0, endRef.current - Date.now());
      setLeft(next);
      if (!next) setRunning(false);
    }, 100);
    return () => window.clearInterval(timer);
  }, [running]);
  const total = (Number(parts.h) * 3600 + Number(parts.m) * 60 + Number(parts.s)) * 1000;
  const shown = Math.ceil((left ?? total) / 1000);
  const toggle = () => { if (running) { setRunning(false); return; } const from = left || total; if (!from) return; endRef.current = Date.now() + from; setLeft(from); setRunning(true); };
  return <><p className="ml-digits" role="timer">{pad(Math.floor(shown / 3600))}:{pad(Math.floor(shown / 60) % 60)}:{pad(shown % 60)}</p>
    {left === null && <div className="ml-convert">{[["h", "Hours", 23], ["m", "Minutes", 59], ["s", "Seconds", 59]].map(([key, label, max]) => <label key={key}><span>{label}</span><input type="number" min="0" max={max} value={parts[key]} onChange={(event) => setParts({ ...parts, [key]: String(Math.max(0, Math.min(max, Math.floor(Number(event.target.value) || 0)))) })} /></label>)}</div>}
    <p className="ml-answer" role="status">{left === 0 && "Time's up"}</p>
    <div className="ml-actions"><button type="button" disabled={!total || left === 0} onClick={toggle}>{running ? "Pause" : "Start"}</button><button type="button" onClick={() => { setRunning(false); setLeft(null); }}>Reset</button></div></>;
}

const FIELDS = ["Name", "Student ID", "Grade", "Section", "Phone", "Email", "Address"];
function StudentForm() {
  const [entry, setEntry] = useState({});
  const [saved, setSaved] = useState([]);
  const [message, setMessage] = useState("");
  const submit = (event) => {
    event.preventDefault();
    if (!FIELDS.some((field) => entry[field]?.trim())) { setMessage("No data entered, fill in the information"); return; }
    setSaved([...saved, entry]); setEntry({}); setMessage("Saved to the sheet below");
  };
  return <><form className="ml-fields" onSubmit={submit}>
    {FIELDS.map((field) => <label key={field}><span>{field}</span><input autoComplete="off" value={entry[field] || ""} onChange={(event) => setEntry({ ...entry, [field]: event.target.value })} /></label>)}
    <div className="ml-actions"><button type="submit">Submit</button></div><p className="ml-answer" role="status">{message}</p></form>
    {saved.length > 0 && <div className="demo-table-scroll" data-lenis-prevent><table><thead><tr>{FIELDS.map((field) => <th key={field}>{field}</th>)}</tr></thead><tbody>{saved.map((row, index) => <tr key={index}>{FIELDS.map((field) => <td key={field}>{row[field]}</td>)}</tr>)}</tbody></table></div>}
  </>;
}

const STATS = [["Project duration", "2.5 months"], ["Lines", "2,300+"], ["Pages", "18"], ["Buttons", "67"], ["Color codes", "242"], ["Entry boxes", "25"], ["Frames", "8"], ["Grids", "98"], ["Labels", "80"], ["Functions", "117"], ["Conditions", "95"], ["Libraries imported", "10"], ["Validations", "141"]];
const CREDITS = [["Shariq", "Calculator, quadratic, cubic and quartic solvers, conversions, clock, timer, stopwatch, validations"], ["Arub", "Student form, notepad, structure, pages, buttons, sounds, design, Excel link, functions"], ["Ahmed", "Structure diagram, flowchart, docs, credits, chart, presentation, research, testing, flyers"]];

export default function MathLabDemo() {
  const [screen, setScreen] = useState("main");
  const [note, setNote] = useState("");
  const current = SCREENS[screen];
  const headingRef = useRef(null);
  const moved = useRef(false);
  const go = (id) => { moved.current = true; setScreen(id); };
  useEffect(() => { if (moved.current) headingRef.current?.focus({ preventScroll: true }); }, [screen]);
  return <div className="demo-app demo-mathlab">
    <div className="ml-bar"><span>{pathTo(screen)}</span>{current.parent && <button type="button" onClick={() => go(current.parent)}>Go back</button>}</div>
    <div className="ml-stage" key={screen}>
      <h3 ref={headingRef} tabIndex="-1" className={screen === "main" ? "ml-logo" : ""}>{current.title}</h3>
      {current.links && <div className="ml-links">{current.links.map((id) => <button type="button" key={id} onClick={() => go(id)}>{SCREENS[id].title}</button>)}</div>}
      {screen === "calculator" && <Calculator />}
      {current.degree && <Polynomial degree={current.degree} equation={current.equation} />}
      {screen === "converter" && <Converter />}
      {screen === "clock" && <Clock />}
      {screen === "timer" && <Timer />}
      {screen === "stopwatch" && <Stopwatch />}
      {screen === "notepad" && <textarea className="ml-notepad" aria-label="Notepad" rows="9" value={note} onChange={(event) => setNote(event.target.value)} />}
      {screen === "form" && <StudentForm />}
      {screen === "docs" && <dl className="ml-stats">{STATS.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
      {screen === "credits" && <dl className="ml-credits">{CREDITS.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
    </div>
    <p className="demo-note">Browser version of the original Tkinter app, rebuilt in JavaScript with the same modules and menus. Nothing you type leaves this page.</p>
  </div>;
}
