import React from "react";
import { FiArrowUpRight } from "react-icons/fi";
import { PageFoot, PageHead, Pill } from "../components/Page";
import { CERTIFICATIONS, LEARNING_GROUPS, PROJECT_ENTRIES, WORKS_PAGES } from "../data/works.mjs";
import { APP_FILES } from "../generated/appFiles";
import { WORKS_CODE_SNIPPETS } from "../generated/worksData";

const COUNTS = { projects: PROJECT_ENTRIES.length, docs: WORKS_CODE_SNIPPETS.length + Object.values(APP_FILES).flat().length, certifications: CERTIFICATIONS.length, learningsources: LEARNING_GROUPS.reduce((sum, group) => sum + group.items.length, 0) };
const UNITS = { projects: "projects", docs: "files", certifications: "certificates", learningsources: "places" };

// /works/: the pages of My works, large.
export function Overview() {
  return <>
    <PageHead title="My works">Software Engineering student at Monash University Malaysia, building with Python, the web and AI. This is what I have made and learned since 2017.</PageHead>
    <nav className="works-list" aria-label="My works">{WORKS_PAGES.map((page, i) => <a key={page.id} href={`/works/${page.id}`} style={{ "--i": i }}>
      <strong>{page.title}</strong><span>{page.summary}</span><small>{COUNTS[page.key] ? `${COUNTS[page.key]} ${UNITS[page.key]}` : ""}</small><FiArrowUpRight aria-hidden="true" />
    </a>)}</nav>
    <p className="works-before"><a href="/old/">My previous portfolio</a> is still there too.</p>
    <PageFoot />
  </>;
}

export function Learning() {
  return <>
    <PageHead way={[["My works", "/works/"]]} title="Learning Sources">The languages, platforms, tools, and communities that have shaped how I build.</PageHead>
    <div className="page-body is-wide sources">{LEARNING_GROUPS.map((group, i) => <section key={group.title} data-rise="" style={{ "--i": i }}>
      <h2>{group.title}<small>{group.items.length}</small></h2>
      <ul>{group.items.map(([name, href]) => <li key={name}><a href={href} target="_blank" rel="noreferrer">{name}<FiArrowUpRight aria-hidden="true" /></a></li>)}</ul>
    </section>)}</div>
    <PageFoot />
  </>;
}

const CONTACTS = [["Mail", "arubbinali@outlook.com", "mailto:arubbinali@outlook.com"], ["Discord", "doaor", null], ["LinkedIn", "arubbinali", "https://www.linkedin.com/in/arubbinali"], ["GitHub", "arubbinali", "https://github.com/arubbinali"]];
export function AboutWorks() {
  return <>
    <PageHead way={[["My works", "/works/"]]} title="About">My portfolio, its history, and where it may go next.</PageHead>
    <div className="page-body is-wide about-works">
      <div className="prose is-large" data-rise="">
        <p>This website serves as my portfolio, showcasing all my solo and group <a href="/works/projects.html">projects</a>, <a href="/works/certifications.html">certifications</a> and <a href="/works/docs.html">docs</a> I've worked on from 2017 to the present day. It is also my latest project and my second professional website, following my work on enhancing my <a href="/works/projects.html#school">school's website</a>.</p>
        <p>While the site is primarily a portfolio at the moment, I am open to exploring different directions for its future purpose. If you have any suggestions, ideas, come across any bugs or have recommendations for improvements, feel free to get in touch.</p>
        <Pill href="/about">More about me</Pill>
      </div>
      <section data-rise="" style={{ "--i": 1 }}><h2>Contact</h2><dl className="facts is-large">{CONTACTS.map(([where, name, href]) => <div key={where}><dt>{where}</dt><dd>{href ? <a href={href} {...(href.startsWith("http") && { target: "_blank", rel: "noreferrer" })}>{name}</a> : name}</dd></div>)}</dl></section>
    </div>
    <PageFoot />
  </>;
}
