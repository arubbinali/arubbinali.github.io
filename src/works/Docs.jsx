import React, { memo, useContext, useEffect, useMemo, useRef, useState } from "react";
import Lenis from "lenis";
import { FiCheck, FiCopy } from "react-icons/fi";
import AnimatedDetails, { DetailsRevealed } from "../components/AnimatedDetails";
import { PageFoot, PageHead, PageTree, Pill } from "../components/Page";
import VirtualCode from "../components/VirtualCode";
import { DOC_GROUPS } from "../data/works.mjs";
import { APP_FILES } from "../generated/appFiles";
import { WORKS_CODE_SNIPPETS } from "../generated/worksData";
import DustText from "../components/DustText";
import Versions from "./Versions";

const JS = new Set("async await break case catch class const continue debugger default delete do else export extends false finally for from function get if import in instanceof let new null of return set static super switch this throw true try typeof undefined var void while with yield".split(" "));
const KEYWORDS = {
  python: new Set("and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield self".split(" ")),
  javascript: JS, js: JS,
  css: new Set("important inherit initial unset auto none block flex grid relative absolute fixed sticky hidden visible solid transparent".split(" ")),
};
const NAMES = { python: "Python", javascript: "JavaScript", js: "JavaScript", css: "CSS", html: "HTML" };

const PATTERNS = {
  html: /(<!--.*?(?:-->|$)|<\/?[A-Za-z][^>]*>|&[A-Za-z#0-9]+;)/g,
  python: /(#.*$|""".*?(?:"""|$)|'''.*?(?:'''|$)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/g,
  other: /(\/\/.*$|\/\*.*?(?:\*\/|$)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/g,
};
// What can go on over several lines, and what ends it.
const LONG = [['"""', '"""'], ["'''", "'''"], ["/*", "*/"], ["<!--", "-->"]];

function kindOf(token, language) {
  if (/^(#|\/\/|\/\*|<!--)/.test(token)) return "comment";
  if (language === "html") return token.startsWith("<") ? "tag" : "entity";
  if (/^['"`]/.test(token)) return "string";
  if (/^\d/.test(token)) return "number";
  return (KEYWORDS[language] || JS).has(token) ? "keyword" : "";
}

// One line in pieces of [kind, text]. `open` is the end of what an earlier line began, or "".
function read(line, language, open) {
  const pieces = [], pattern = new RegExp(PATTERNS[language] || PATTERNS.other);
  let last = 0, match;
  if (open) {
    const end = line.indexOf(open), kind = /["']/.test(open) ? "string" : "comment";
    if (end < 0) return { pieces: [[kind, line]], open };
    last = pattern.lastIndex = end + open.length;
    pieces.push([kind, line.slice(0, last)]);
    open = "";
  }
  while ((match = pattern.exec(line))) {
    const token = match[0];
    if (match.index > last) pieces.push(["", line.slice(last, match.index)]);
    pieces.push([kindOf(token, language), token]);
    last = pattern.lastIndex;
    const long = LONG.find(([begin]) => token.startsWith(begin));
    if (long && (token.length < long[0].length + long[1].length || !token.endsWith(long[1]))) open = long[1];
  }
  if (last < line.length) pieces.push(["", line.slice(last)]);
  return { pieces, open };
}

// For every line, what is still open when it begins.
function openings(code, language) {
  let open = "";
  return code.split(/\r?\n/).map((line) => { const before = open; open = read(line, language, open).open; return before; });
}

const highlightedLine = (open) => (line, language, index) => read(line, language, open[index]).pieces.map(([kind, text], i) => kind ? <span className={`tok-${kind}`} key={i}>{text}</span> : text);

const Short = memo(function Short({ code, language }) { const show = highlightedLine(openings(code, language)); return code.split(/\r?\n/).map((line, i) => <span className="works-code-line" key={i}>{show(line, language, i)}{"\n"}</span>); });

function Copy({ code }) {
  const [done, setDone] = useState(false), later = useRef(0);
  useEffect(() => () => window.clearTimeout(later.current), []);
  const copy = () => navigator.clipboard.writeText(code).then(() => { setDone(true); window.clearTimeout(later.current); later.current = window.setTimeout(() => setDone(false), 1800); }).catch(() => {});
  return <button type="button" className="code-copy" onClick={copy}>{done ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />}<span aria-live="polite">{done ? "Copied" : "Copy"}</span></button>;
}

// The code of a file, which is either there already or fetched as soon as somebody opens it.
function useCode({ code, url }, wanted) {
  const [got, setGot] = useState(code ?? null), [failed, setFailed] = useState(false), needed = wanted && got === null && !failed;
  useEffect(() => {
    if (!needed) return undefined;
    let live = true;
    fetch(url).then((answer) => (answer.ok ? answer.text() : Promise.reject(new Error(String(answer.status))))).then((text) => { if (live) setGot(text.replace(/\r\n/g, "\n").trimEnd()); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [needed, url]);
  return [got, failed];
}

// Rendered once before the height of the opening is measured, and then kept.
function Code({ item: file, preview }) {
  const pane = useRef(null), revealed = useContext(DetailsRevealed);
  const [code, failed] = useCode(file, revealed), item = useMemo(() => ({ ...file, code }), [file, code]);
  const show = useMemo(() => (revealed && !preview && item.code !== null ? highlightedLine(openings(item.code, item.language)) : null), [revealed, preview, item]);
  useEffect(() => {
    if (preview || !revealed || !show || !pane.current) return undefined;
    const wheel = new Lenis({ wrapper: pane.current, content: pane.current.querySelector(".code-inner"), duration: 1.2, easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)), smoothWheel: true });
    let frame;
    const step = (time) => { wheel.raf(time); frame = window.requestAnimationFrame(step); };
    frame = window.requestAnimationFrame(step);
    return () => { window.cancelAnimationFrame(frame); wheel.destroy(); };
  }, [preview, revealed, show]);
  return <div className="code">
    {revealed && <div className="code-bar"><span>{item.title}</span>{preview ? <span>The first lines only</span> : item.code !== null && <Copy code={item.code} />}</div>}
    <div ref={pane} className="code-pane" data-lenis-prevent={preview ? undefined : "true"} tabIndex="0" role="region" aria-label={`The code of ${item.title}`}>
      {revealed && item.code === null && <p className="code-wait" role="status">{failed ? "This file could not be loaded. It is on GitHub too." : "Loading"}</p>}
      {revealed && item.code !== null && <div className="code-inner">{preview ? <pre className="works-virtual-code"><code><Short code={item.code} language={item.language} /></code></pre> : <VirtualCode code={item.code} language={item.language} paneRef={pane} renderLine={show} />}</div>}
    </div>
  </div>;
}

const CHAPTERS = [["project-docs", "Projects", DOC_GROUPS.filter((group) => group.project.includes("projects"))], ["certification-docs", "Certifications", DOC_GROUPS.filter((group) => group.project.includes("certifications"))]];
const LANGUAGES = [["python", "Python"], ["javascript", "The page, in JavaScript"], ["css", "How it looks, in CSS"]];
const SHORT = { "mysql-docs": "Query Visualizer", "inheritance-docs": "Inheritance", "gui-docs": "MathLab GUI", "school-docs": "School website", "discord-docs": "Discord bots", "pcap-docs": "PCAP", "pcep-docs": "PCEP" };
const TREE = CHAPTERS.map(([id, name, groups]) => ({ id, name, children: groups.map((group) => ({ id: group.id, name: SHORT[group.id], children: group.versions?.map((one) => ({ id: `${group.id}-${one.id}`, name: one.name })) })) }));
const TITLES = { "pcap-docs": "PCAP notes", "pcep-docs": "PCEP notes" };

const Files = ({ list, preview }) => <div className="files" data-rise="">{list.map((item) => <AnimatedDetails className="file" key={item.title} summary={<><strong>{item.title}</strong><span>{NAMES[item.language] || item.language}</span><span>{preview ? "Preview" : `${(item.lines || item.code.split("\n").length).toLocaleString("en")} lines`}</span><i aria-hidden="true" /></>}><Code item={item} preview={preview} /></AnimatedDetails>)}</div>;

// The files of a project, and where else they are. `version` is one of several.
function Source({ group, version = {} }) {
  const { note = group.note, source = group.source } = version, newest = group.app && version.id === group.versions[0].id;
  const files = newest ? APP_FILES[group.app] : WORKS_CODE_SNIPPETS.filter((item) => item.section === group.id.replace(/-/g, " ")), project = `${group.project}${version.id ? `-${version.id}` : ""}`;
  return <>
    <p className="part-line" data-rise="">{note.replace(" · ", ", ")}{newest && ". This is the code that runs on this site. What the three apps share is with it on GitHub."}</p>
    {newest ? LANGUAGES.map(([id, name]) => <section className="files-group" key={id}><h4 data-rise="">{name}</h4><Files list={files.filter((item) => item.language === id)} /></section>) : <Files list={files} preview={group.id === "school-docs"} />}
    <div className="pills" data-rise="">{source && <Pill href={source}>GitHub source</Pill>}<Pill href={project}>{project.includes("projects") ? "View the project" : "View the certification"}</Pill></div>
  </>;
}

export default function Docs() {
  return <>
    <PageHead way={[["My works", "/works/"]]} title="Docs">The source of my projects and my certification notes, file by file. Open one to read it here.</PageHead>
    <div className="page-body">
      <PageTree name="Docs" items={TREE} />
      <div className="page-parts">
        {CHAPTERS.map(([id, name, groups]) => <section className="chapter" id={id} key={id} aria-label={name}>
          {groups.map((group) => <article className="part is-docs" id={group.id} key={group.id}>
            <header><DustText>{TITLES[group.id] || group.title}</DustText></header>
            {group.versions ? <Versions of={group.id} title={group.title} list={group.versions}>{(version) => <Source group={group} version={version} />}</Versions> : <Source group={group} />}
          </article>)}
        </section>)}
      </div>
    </div>
    <PageFoot />
  </>;
}
