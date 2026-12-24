import React from "react";
import LogoLoop from "../@/components/LogoLoop";
import { Link } from "react-router-dom";
import { SiCplusplus, SiJavascript, SiLinux, SiPython, SiReact, SiTailwindcss, SiTypescript } from "react-icons/si";
import { FaJava } from "react-icons/fa6";
import { FiArrowRight, FiArrowUpRight } from "react-icons/fi";
import "./gatewayIntro.css";

// JavaScript and TypeScript are both square tiles, so keep them apart.
const TECH_LOGOS = [
  { node: <SiPython />, title: "Python", href: "https://www.python.org", hoverColor: "#ffd43b" },
  { node: <SiJavascript />, title: "JavaScript", href: "https://developer.mozilla.org/docs/Web/JavaScript", hoverColor: "#f7df1e" },
  { node: <SiReact />, title: "React", href: "https://react.dev", hoverColor: "#61dafb" },
  { node: <FaJava />, title: "Java", href: "https://www.java.com", hoverColor: "#f89820" },
  { node: <SiTypescript />, title: "TypeScript", href: "https://www.typescriptlang.org", hoverColor: "#3178c6" },
  { node: <SiCplusplus />, title: "C++", href: "https://isocpp.org", hoverColor: "#659ad2" },
  { node: <SiTailwindcss />, title: "Tailwind CSS", href: "https://tailwindcss.com", hoverColor: "#38bdf8" },
  { node: <SiLinux />, title: "Linux", href: "https://www.kernel.org", hoverColor: "#fcc624" },
];

// Wordmark-only main page: the heading, with the tech logo loop directly under it.
export default function GatewaySimple({ active = true }) {
  return <section
    className={`mg-index${active ? "" : " is-inactive"}`}
    aria-hidden={!active}
    inert={!active || undefined}>
    <div className="mg-index-inner">
      <div className="mg-brand-wrap"><h1 className="mg-brand">doaor</h1></div>
      <div className="mg-logos">
        <LogoLoop
          logos={TECH_LOGOS}
          speed={100}
          direction="left"
          logoHeight={48}
          gap={56}
          hoverSpeed={0}
          scaleOnHover
          ariaLabel="Technology stack"
        />
      </div>
      <nav className="mg-cta" aria-label="Start here">
        <Link className="mg-cta-primary" to="/works/projects.html" tabIndex={active ? undefined : -1}>View my works <FiArrowRight aria-hidden="true" className="mg-cta-icon" /></Link>
        <Link className="mg-cta-primary" to="/about" tabIndex={active ? undefined : -1}>About <FiArrowRight aria-hidden="true" className="mg-cta-icon" /></Link>
        <a className="mg-cta-primary mg-cta-games" href="/games/" tabIndex={active ? undefined : -1}>Games <FiArrowRight aria-hidden="true" className="mg-cta-icon" /></a>
        <a href="https://github.com/arubbinali" target="_blank" rel="noreferrer" tabIndex={active ? undefined : -1}>GitHub <FiArrowUpRight aria-hidden="true" className="mg-cta-icon" /></a>
        <a href="https://www.linkedin.com/in/arubbinali/" target="_blank" rel="noreferrer" tabIndex={active ? undefined : -1}>LinkedIn <FiArrowUpRight aria-hidden="true" className="mg-cta-icon" /></a>
      </nav>
    </div>
  </section>;
}
