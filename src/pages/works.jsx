import React, { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import "../App.css";
import "./works.css";
import { useRise } from "../components/Page";
import { scrollToSection } from "../smoothScroll";
import Certifications from "../works/Certifications";
import Docs from "../works/Docs";
import { AboutWorks, Learning, Overview } from "../works/More";
import Projects from "../works/Projects";

const PAGES = { projects: ["Projects", Projects], docs: ["Docs", Docs], certifications: ["Certifications", Certifications], learningsources: ["Learning Sources", Learning], about: ["About my works", AboutWorks] };

export default function Works() {
  const { pathname, hash } = useLocation(), page = useRef(null);
  const key = (pathname.split("/").filter(Boolean).pop() || "").toLowerCase().replace(/\.html$/, "");
  const [title, Shown] = PAGES[key] || ["My works", Overview];
  useRise(page, key);
  useEffect(() => { document.title = `${title} | doaor`; }, [title]);
  // To the part of the page the address names, once the page stands.
  useEffect(() => {
    if (!hash) return undefined;
    const later = window.setTimeout(() => scrollToSection(decodeURIComponent(hash.slice(1))), 160);
    return () => window.clearTimeout(later);
  }, [hash]);
  return <main className="page works" id="top" ref={page}><Shown /></main>;
}
