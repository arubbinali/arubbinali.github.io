import React, { useEffect, useRef, useState } from "react";
import { createEngine } from "./sqlEngine";

const TABS = [
  { id: "select", label: "Select data" },
  { id: "edit", label: "Edit data" },
  { id: "schema", label: "Table schema" },
];

const EXAMPLES = {
  select: ["SELECT * FROM space.planets", "SELECT * FROM space.planets ORDER BY moons DESC", "SELECT s.name, m.subject, m.mark FROM students s JOIN marks m ON m.student_id = s.id ORDER BY m.mark DESC", "SHOW TABLES"],
  edit: ["INSERT INTO students VALUES (7, 'Student G', 11, 'B', 'Penang')", "UPDATE space.planets SET moons = 274 WHERE id = 6", "UPDATE marks SET mark = 99 WHERE student_id = 2 AND subject = 'CS'", "DELETE FROM students WHERE grade = 10"],
};

const touchedTable = (sql) => sql.match(/^\s*(?:insert\s+into|update|delete\s+from)\s+([\w.`"]+)/i)?.[1];

function ResultTable({ result }) {
  if (!result) return <p className="demo-empty">Results show up here.</p>;
  if (result.error) return <p className="demo-error" role="alert">Error: {result.error}</p>;
  return <>
    {result.message && <p className="demo-ok">{result.message}</p>}
    {result.columns.length > 0 && <div className="demo-table-scroll" data-lenis-prevent tabIndex="0" role="region" aria-label="Query result">
      <table><thead><tr>{result.columns.map((name, index) => <th key={`${name}-${index}`}>{name}</th>)}</tr></thead>
        <tbody>{result.values.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, index) => <td key={index}>{cell === null ? <i>NULL</i> : String(cell)}</td>)}</tr>)}</tbody></table>
      {!result.values.length && <p className="demo-empty">Empty set</p>}
    </div>}
  </>;
}

export default function SqlDemo() {
  const engineRef = useRef(null), draft = useRef("");
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState("");
  const [tab, setTab] = useState("select");
  const [database, setDatabase] = useState("school");
  const [query, setQuery] = useState(EXAMPLES.select[0]);
  const [history, setHistory] = useState([]);
  const [cursor, setCursor] = useState(-1);
  const [result, setResult] = useState(null);
  const [table, setTable] = useState("students");
  const [schema, setSchema] = useState(null);

  useEffect(() => {
    let live = true;
    createEngine().then((engine) => {
      if (!live) { engine.close(); return; }
      engineRef.current = engine;
      setReady(true);
    }).catch((error) => { if (live) setFailure(error.message); });
    return () => { live = false; engineRef.current?.close(); engineRef.current = null; };
  }, []);

  if (failure) return <div className="demo-app"><p className="demo-error" role="alert">{failure}</p></div>;
  if (!ready) return <div className="demo-app"><p className="demo-empty" role="status">Loading the database…</p></div>;

  const engine = engineRef.current;
  const databases = engine.databases();
  const tables = databases.includes(database) ? engine.tables(database) : [];

  const execute = (sql) => {
    const text = sql.trim();
    if (!text) { setResult({ error: "No query given, enter a query" }); return; }
    setHistory((items) => [...items, text]);
    setCursor(-1);
    try {
      const outcome = engine.run(text, database);
      if (outcome.use) setDatabase(outcome.use);
      // Like the original: after an edit, show the table that changed.
      const touched = touchedTable(text);
      setResult(touched && !outcome.columns.length ? { ...engine.run(`SELECT * FROM ${touched}`, database), message: outcome.message } : outcome);
    } catch (error) {
      setResult({ error: error.message });
    }
  };

  const inspect = (name, target = database) => {
    setTable(name);
    if (!name) { setSchema(null); return; }
    try {
      setSchema({ description: engine.describe(name, target), rows: engine.run(`SELECT * FROM "${target}"."${name}" LIMIT 50`) });
    } catch (error) {
      setSchema({ description: { error: error.message } });
    }
  };

  const openTab = (id) => {
    setTab(id);
    if (id === "schema") inspect(tables.includes(table) ? table : tables[0] || "");
    else { setQuery(EXAMPLES[id][0]); setResult(null); }
  };

  const chooseDatabase = (name) => {
    setDatabase(name);
    if (tab === "schema") inspect(engine.tables(name)[0] || "", name);
  };

  const recall = (event) => {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); execute(query); return; }
    // Like the original: arrow up brings the last query back. In a query over several lines the arrows move the cursor, and Alt does it.
    if (!history.length || (query.includes("\n") && !event.altKey)) return;
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (cursor < 0) draft.current = query;
      const next = Math.min(cursor + 1, history.length - 1);
      setCursor(next); setQuery(history[history.length - 1 - next]);
    } else if (event.key === "ArrowDown" && cursor >= 0) {
      event.preventDefault();
      setCursor(cursor - 1); setQuery(cursor ? history[history.length - cursor] : draft.current);
    }
  };

  return <div className="demo-app demo-sql">
    <div className="demo-toolbar">
      <div className="demo-tabs" role="group" aria-label="Tools">{TABS.map((item) => <button key={item.id} type="button" aria-pressed={tab === item.id} onClick={() => openTab(item.id)}>{item.label}</button>)}</div>
      <label>Database <select value={database} onChange={(event) => chooseDatabase(event.target.value)}>{databases.map((name) => <option key={name}>{name}</option>)}</select></label>
      {tab === "schema" && <label>Table <select value={table} onChange={(event) => inspect(event.target.value)}>{tables.map((name) => <option key={name}>{name}</option>)}</select></label>}
    </div>
    {tab !== "schema" ? <div className="demo-sql-grid">
      <div>
        <label className="demo-label" htmlFor="sql-query">{tab === "select" ? "Enter a select query" : "Enter an insert, update or delete query"}</label>
        <textarea id="sql-query" rows="3" spellCheck="false" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={recall} />
        <div className="demo-row"><button className="demo-primary" type="button" onClick={() => execute(query)}>Run query</button><button type="button" onClick={() => setResult(null)}>Clear result</button></div>
        <p className="demo-label">Try one of these</p>
        <div className="demo-examples">{EXAMPLES[tab].map((sql) => <button type="button" key={sql} onClick={() => setQuery(sql)}>{sql}</button>)}</div>
      </div>
      <div>
        <p className="demo-label">Query history</p>
        <ol className="demo-history" data-lenis-prevent>{history.length ? history.map((sql, index) => <li key={index}><button type="button" onClick={() => setQuery(sql)}>{sql}</button></li>) : <li className="demo-empty">Nothing run yet.</li>}</ol>
        <button type="button" onClick={() => setHistory([])} disabled={!history.length}>Clear history</button>
      </div>
      <div className="demo-sql-result"><p className="demo-label">Result</p><ResultTable result={result} /></div>
    </div> : <div className="demo-schema">
      <p className="demo-label">Table description</p><ResultTable result={schema?.description} />
      {schema?.rows && <><p className="demo-label">Table</p><ResultTable result={schema.rows} /></>}
    </div>}
    <p className="demo-note">Browser version of the desktop app, rebuilt on an in-memory SQLite database with made-up data. The original connects to a real MySQL server. Reloading the page resets everything.</p>
  </div>;
}
