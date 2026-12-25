import React, { Fragment, memo, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import { GLOSSARY } from "./library";
import DustText from "../components/DustText";

const TERMS = new RegExp(`\\b(${Object.keys(GLOSSARY).sort((a, b) => b.length - a.length).join("|")})\\b`, "gi");
const ARABIC = /[\u0600-\u06ff]/;
const saidBy = (children) => React.Children.toArray(children).map((child) => (typeof child === "string" ? child : saidBy(child.props?.children))).join("");
const idOf = (text) => `on-${text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

// The parts of a text, for the tree beside it.
export const partsOf = (markdown) => [...markdown.matchAll(/^##\s+(.+)$/gm)].map(([, name]) => name.replace(/[*_`]/g, "").trim()).map((name) => ({ id: idOf(name), name }));

// One text of the library. A word from the glossary is marked where it comes up first; what it
// means is shown at the foot of the screen.
export default memo(function Article({ text }) {
  const [term, setTerm] = useState(null);
  const parts = useMemo(() => {
    const met = new Set();
    const explain = (children) => React.Children.map(children, (child) => {
      if (typeof child !== "string") return React.isValidElement(child) && child.props.children ? React.cloneElement(child, {}, explain(child.props.children)) : child;
      return child.split(TERMS).map((piece, i) => {
        const key = piece.toLowerCase().replace("quraan", "quran");
        if (!GLOSSARY[key] || met.has(key)) return <Fragment key={i}>{piece}</Fragment>;
        met.add(key);
        const show = () => setTerm([piece, GLOSSARY[key]]), hide = () => setTerm(null);
        return <button key={i} type="button" className="term" title={GLOSSARY[key]} onPointerEnter={show} onPointerLeave={hide} onFocus={show} onBlur={hide} onClick={show}>{piece}</button>;
      });
    });
    const Head = (Tag) => function Heading({ children }) { return <Tag id={idOf(saidBy(children))}>{children}</Tag>; };
    return {
      p: ({ children }) => (ARABIC.test(saidBy(children)) && !/[a-z]{4}/i.test(saidBy(children)) ? <p lang="ar" dir="rtl">{children}</p> : <p>{explain(children)}</p>),
      li: ({ children }) => <li>{explain(children)}</li>,
      a: ({ children, href }) => <a href={href} {...(/^https?:/.test(href) && { target: "_blank", rel: "noreferrer" })}>{children}</a>,
      h1: ({ children }) => <DustText id={idOf(saidBy(children))}>{children}</DustText>, h2: Head("h3"), h3: Head("h4"),
      h4: ({ children }) => <p className="reading-note">{children}</p>,
    };
    // A new text starts with no word met.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return <>
    <ReactMarkdown components={parts}>{text}</ReactMarkdown>
    <p className="meaning" data-open={term ? "" : undefined} aria-hidden="true">{term && <><b>{term[0]}</b>{term[1]}</>}</p>
  </>;
});
