import React, { useCallback, useEffect, useRef, useState } from "react";
import { WORKS_CODE_SNIPPETS } from "../generated/worksData";
import { loadScript, loadStyle } from "./loadScript";
import RUNNER from "./inheritanceRunner";

const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/";
const XTERM = "https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0/";
const SOURCE = WORKS_CODE_SNIPPETS.find((item) => item.title === "Inheritance.py")?.code || "";

// Answers in the order the program asks: husband, wives, father, mother,
// daughters, sons, brothers, sisters, three grandparents, grandsons,
// granddaughters, wealth, zakat, mehr, loan, will.
const SAMPLE = [0, 1, 1, 1, 2, 1, 0, 0, 0, 0, 0, 0, 0, 120000, 2000, 0, 5000, 10000].map(String);

let runtime = null;
function loadRuntime(onStep) {
  if (!runtime) {
    runtime = (async () => {
      onStep("Downloading Python…");
      await loadScript(`${PYODIDE}pyodide.js`);
      const pyodide = await window.loadPyodide({ indexURL: PYODIDE });
      onStep("Installing rich and art…");
      await pyodide.loadPackage("micropip");
      await pyodide.runPythonAsync("import micropip\nawait micropip.install(['rich==15.0.0', 'art==6.5'])");
      return pyodide;
    })();
    runtime.catch(() => { runtime = null; });
  }
  return runtime;
}

const PIE_COLORS = ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b", "#e377c2", "#7f7f7f", "#bcbd22", "#17becf", "#aec7e8", "#ffbb78", "#98df8a"];
function SharePie({ slices }) {
  const total = slices.reduce((sum, [, value]) => sum + value, 0);
  let turn = 0;
  const point = (at) => `${100 + 90 * Math.sin(at * 2 * Math.PI)} ${100 - 90 * Math.cos(at * 2 * Math.PI)}`;
  const parts = slices.map(([name, value], index) => {
    const share = value / total;
    const from = turn;
    turn += share;
    return { name, share, color: PIE_COLORS[index % PIE_COLORS.length], path: share > .9999 ? null : `M100 100L${point(from)}A90 90 0 ${share > .5 ? 1 : 0} 1 ${point(turn)}Z` };
  });
  return <figure className="demo-chart">
    <svg viewBox="0 0 200 200" aria-hidden="true">{parts.map((part) => part.path ? <path key={part.name} d={part.path} fill={part.color} stroke="#0b0d11" strokeWidth="1.5" /> : <circle key={part.name} cx="100" cy="100" r="90" fill={part.color} />)}</svg>
    <figcaption><strong>Share of the inheritance</strong><ul>{parts.map((part) => <li key={part.name}><i style={{ background: part.color }} />{part.name}<b>{(part.share * 100).toFixed(1)}%</b></li>)}</ul></figcaption>
  </figure>;
}

export default function InheritanceDemo() {
  const hostRef = useRef(null);
  const termRef = useRef(null);
  const runRef = useRef(null);
  const fastRef = useRef(true);
  const [status, setStatus] = useState("Starting…");
  const [phase, setPhase] = useState("loading");
  const [fast, setFast] = useState(true);
  const [line, setLine] = useState("");
  const [chart, setChart] = useState([]);

  fastRef.current = fast;

  const submit = useCallback((text) => {
    const run = runRef.current;
    if (!run?.resolve) return;
    const { resolve } = run;
    run.resolve = null;
    run.reject = null;
    termRef.current?.write(`${text}\r\n`);
    setPhase("running");
    resolve(text);
  }, []);

  const stop = useCallback(() => {
    const run = runRef.current;
    if (!run) return;
    run.stopped = true;
    run.reject?.(new Error("stopped"));
    run.wake?.();
  }, []);

  const start = useCallback(async (answers = []) => {
    stop();
    await runRef.current?.finished;
    const run = { stopped: false, answers: [...answers], resolve: null, reject: null };
    let finish;
    run.finished = new Promise((resolve) => { finish = resolve; });
    runRef.current = run;
    setChart([]);
    setPhase("loading");
    try {
      loadStyle(`${XTERM}css/xterm.min.css`);
      await loadScript(`${XTERM}lib/xterm.min.js`);
      if (run.stopped || !hostRef.current) return;
      if (!termRef.current) {
        const small = window.innerWidth < 700;
        const fontSize = small ? 9 : 13;
        const cols = Math.max(60, Math.min(118, Math.floor((hostRef.current.clientWidth - 24) / (fontSize * 0.602))));
        const term = new window.Terminal({
          cols, rows: 26, fontSize, convertEol: true, disableStdin: true, scrollback: 4000,
          fontFamily: "Consolas, 'Cascadia Mono', Menlo, monospace",
          theme: { background: "#07090b", foreground: "#e4e8ea", cursor: "#07090b" },
        });
        term.open(hostRef.current);
        termRef.current = term;
      }
      const term = termRef.current;
      term.reset();
      const pyodide = await loadRuntime(setStatus);
      if (run.stopped) return;
      setPhase("running");
      pyodide.setStdout({ write: (bytes) => { if (!run.stopped) term.write(new Uint8Array(bytes)); return bytes.length; }, isatty: true });
      const scope = pyodide.toPy({ demo_source: SOURCE, demo_columns: term.cols });
      scope.set("demo_chart", (data) => setChart(JSON.parse(data)));
      scope.set("demo_sleep", (seconds) => new Promise((resolve, reject) => {
        if (run.stopped) { reject(new Error("stopped")); return; }
        const timer = window.setTimeout(resolve, seconds * (fastRef.current ? 120 : 1000));
        run.wake = () => { window.clearTimeout(timer); reject(new Error("stopped")); };
      }));
      scope.set("demo_input", (prompt) => new Promise((resolve, reject) => {
        if (run.stopped) { reject(new Error("stopped")); return; }
        term.write(prompt);
        if (run.answers.length) {
          const answer = run.answers.shift();
          term.write(`${answer}\r\n`);
          window.setTimeout(() => (run.stopped ? reject(new Error("stopped")) : resolve(answer)), 60);
          return;
        }
        run.resolve = resolve;
        run.reject = reject;
        setPhase("waiting");
      }));
      try {
        await pyodide.runPythonAsync(RUNNER, { globals: scope });
      } finally {
        scope.destroy();
      }
      if (!run.stopped) setPhase("done");
    } catch (error) {
      if (!run.stopped) {
        setPhase("error");
        setStatus(String(error?.message || error).trim().split("\n").pop());
      }
    } finally {
      finish();
    }
  }, [stop]);

  useEffect(() => {
    start();
    return () => {
      stop();
      termRef.current?.dispose();
      termRef.current = null;
    };
  }, [start, stop]);

  const waiting = phase === "waiting";
  return <div className="demo-app demo-terminal">
    <div className="demo-toolbar">
      <span role="status" className={`demo-state is-${phase}`}>
        {phase === "loading" ? status : phase === "waiting" ? "Waiting for your answer" : phase === "running" ? "Running Inheritance.py" : phase === "done" ? "Finished" : status}
      </span>
      <label><input type="checkbox" checked={fast} onChange={(event) => setFast(event.target.checked)} /> Speed up animations</label>
      <button type="button" disabled={phase === "loading"} onClick={() => start(SAMPLE)}>Run a sample family</button>
      <button type="button" disabled={phase === "loading"} onClick={() => start()}>Restart</button>
    </div>
    <div className="demo-xterm" ref={hostRef} data-lenis-prevent />
    <form className="demo-prompt" onSubmit={(event) => { event.preventDefault(); if (!waiting || !line.trim()) return; submit(line.trim()); setLine(""); }}>
      <label htmlFor="inheritance-answer">Your answer</label>
      <input id="inheritance-answer" inputMode="numeric" autoComplete="off" value={line} disabled={!waiting}
        placeholder={waiting ? "Type a number, then Enter" : ""} onChange={(event) => setLine(event.target.value)} />
      <button type="submit" disabled={!waiting || !line.trim()}>Enter</button>
    </form>
    {chart.length > 0 && <SharePie slices={chart} />}
    <p className="demo-note">This is the original 2021 Python source running in your browser; only the pie chart is redrawn by this page. It is a school project, so check real inheritance cases with a scholar.</p>
  </div>;
}
