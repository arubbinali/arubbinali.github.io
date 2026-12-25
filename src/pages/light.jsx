import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FiArrowRight } from "react-icons/fi";
import { PageFoot, PageHead, PageTree, Pill, useRise } from "../components/Page";
import Article, { partsOf } from "../light/Article";
import ReadingTools, { useArabic, useTint } from "../light/ReadingTools";
import { DIRECTORY, ENTRIES, latestText, NOTE, pathOf, READERS, textOf, UI_COPY, wordsIn } from "../light/library";
import { jumpTo } from "../smoothScroll";
import DustText from "../components/DustText";
import "../light/light.css";

const copy = UI_COPY.en, LIGHT = ["Light", "/main"], LIBRARY = ["Library", "/light"];
const count = (number, one) => `${number.toLocaleString("en")} ${number === 1 ? one : `${one}s`}`;
const sizeOf = (entry) => (entry.id === "signs" ? count(READERS.length, "reading") : count(wordsIn(textOf(entry)), "word"));

function Readings({ of }) {
  return <div className="readings">{of.map((entry) => <a key={entry.id} href={pathOf(entry)}>
    <strong>{entry.title}</strong><span>{entry.description}</span><small>{sizeOf(entry)}</small><FiArrowRight aria-hidden="true" />
  </a>)}</div>;
}

function Library() {
  const page = useRef(null);
  const tree = useMemo(() => DIRECTORY.map((section) => ({ id: section.id, name: section.title })), []);
  useTint();
  useArabic(); // the texts one opens from here have verses in them
  useRise(page);
  useEffect(() => { document.title = "The light library | doaor"; }, []);
  return <main className="page library" id="top" ref={page}>
    <PageHead way={[LIGHT]} title={copy.intro}>{copy.introNote}</PageHead>
    <div className="page-body">
      <PageTree name={copy.library} items={tree} />
      <div className="page-parts">
        {DIRECTORY.map((section) => <section key={section.id} id={section.id} className="library-part">
          <header><DustText>{section.title}</DustText><p data-rise="">{section.eyebrow}</p></header>
          <div data-rise=""><Readings of={ENTRIES.filter((entry) => entry.section === section)} />
          {section.id === "introduction" && <nav className="library-readers" aria-label={copy.reading}><span>{copy.reading} a</span>{READERS.map((reader) => <a key={reader.id} href={pathOf(ENTRIES[0], reader)}>{reader.label}</a>)}</nav>}</div>
        </section>)}
        <aside className="library-note" data-rise=""><p>{NOTE}</p><Pill href="/about">{copy.contribute}</Pill></aside>
      </div>
    </div>
    <PageFoot />
  </main>;
}

// Whose eyes the first text is read with.
function Readers({ entry, reader }) {
  const navigate = useNavigate(), [near, setNear] = useState(null);
  const an = /^[aeiou]/i.test((near || reader)?.label || "") ? "an" : "a";
  const choose = (one) => navigate(pathOf(entry, one), { replace: Boolean(reader), state: { skipIntro: true } });
  return <div className="readers" data-open={reader ? undefined : ""} role="group" aria-label={`${copy.reading} ${an}`} onPointerLeave={() => setNear(null)}>
    <p aria-hidden="true">{copy.reading} {an}</p>
    <div className={reader ? "choice" : "readers-all"}>{READERS.map((one) => <button key={one.id} type="button" aria-pressed={reader ? one === reader : undefined} onPointerEnter={() => setNear(one)} onFocus={() => setNear(one)} onBlur={() => setNear(null)} onClick={() => choose(one)}>{one.label}{!reader && <FiArrowRight aria-hidden="true" />}</button>)}</div>
  </div>;
}

function Reading({ entry, reader }) {
  const page = useRef(null), article = useRef(null), [tint, setTint] = useTint(), find = new URLSearchParams(useLocation().search).get("find");
  useArabic();
  const open = entry.id !== "signs" || Boolean(reader), key = `${entry.id}/${reader?.id || ""}`;
  const [fresh, setFresh] = useState([]);
  const markdown = fresh[0] === key ? fresh[1] : open ? textOf(entry, reader) : "";
  // The page already has the name of the text above it.
  const text = useMemo(() => markdown.replace(/^\s*#\s+(.+)\s*$/m, (line, name) => (name.replace(/\W+/g, "").toLowerCase() === entry.title.replace(/\W+/g, "").toLowerCase() ? "" : line)), [markdown, entry.title]);
  const parts = useMemo(() => partsOf(text), [text]);
  const next = useMemo(() => { const at = ENTRIES.indexOf(entry); return [...ENTRIES.slice(at + 1), ...ENTRIES.slice(0, at)].slice(0, 3); }, [entry]);

  useRise(page);
  useEffect(() => { document.title = `${entry.title} | doaor`; }, [entry]);
  useEffect(() => {
    if (!open) return undefined;
    let here = true;
    latestText(entry, reader).then((latest) => { if (here && latest !== textOf(entry, reader)) setFresh([key, latest]); });
    return () => { here = false; };
  }, [entry, reader, open, key]);
  useEffect(() => {
    // From the search: to the passage that was found.
    if (!find || !article.current) return undefined;
    const walk = document.createTreeWalker(article.current, window.NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const at = node.nodeValue.toLowerCase().indexOf(find.toLowerCase());
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + find.length);
      const show = () => {
        jumpTo(Math.max(0, window.scrollY + range.getBoundingClientRect().top - window.innerHeight * 0.4));
        if (!("highlights" in CSS)) return;
        CSS.highlights.set("found", new window.Highlight(range));
      };
      const timer = window.setTimeout(show, 60);
      return () => { window.clearTimeout(timer); window.CSS.highlights?.delete("found"); };
    }
    return undefined;
  }, [key, find]);

  return <main className="page reader" id="top" ref={page}>
    <PageHead way={[LIGHT, LIBRARY, [entry.section.title, `/light#${entry.section.id}`]]} title={entry.title}>{entry.description}</PageHead>
    {entry.id === "signs" && <Readers entry={entry} reader={reader} />}
    {open && <>
      <ReadingTools article={article} tint={tint} setTint={setTint} />
      <div className="page-body reader-body">
        {parts.length > 1 ? <PageTree name="On this page" items={parts} /> : <div className="page-side" />}
        <article className="reading" key={key} ref={article}><Article text={text} /></article>
      </div>
    </>}
    <section className="reading-next" aria-label="More from the library"><DustText>Read on</DustText><div data-rise=""><Readings of={next} /></div></section>
    <PageFoot />
  </main>;
}

export default function Light() {
  const [, id, who] = useLocation().pathname.split("/").filter(Boolean), entry = ENTRIES.find((one) => one.id === id);
  if (!entry) return <Library />;
  return <Reading key={entry.id} entry={entry} reader={entry.id === "signs" ? READERS.find((one) => one.id === who) : null} />;
}
