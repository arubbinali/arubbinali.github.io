import React from "react";
import LogoLoop from "../@/components/LogoLoop";
import { Link } from "react-router-dom";
import { SiReact, SiPython, SiTypescript, SiTailwindcss } from "react-icons/si";
import { FiArrowRight, FiArrowUpRight } from "react-icons/fi";
import "./gatewayIntro.css";

const TECH_LOGOS = [
  { node: <SiReact />, title: "React", href: "https://react.dev", hoverColor: "#61dafb" },
  { node: <SiPython />, title: "Python", href: "https://www.python.org", hoverColor: "#ffd43b" },
  { node: <SiTypescript />, title: "TypeScript", href: "https://www.typescriptlang.org", hoverColor: "#3178c6" },
  { node: <SiTailwindcss />, title: "Tailwind CSS", href: "https://tailwindcss.com", hoverColor: "#38bdf8" },
];

// Wordmark-only main page: the heading, with the tech logo loop directly under it.
export default function GatewaySimple({ active = true }) {
  return <section
    className={`mg-index${active ? "" : " is-inactive"}`}
    aria-hidden={!active}
    inert={!active || undefined}>
    <div className="mg-index-inner">
      <h1 className="mg-brand">doaor</h1>
      <p className="mg-intro">Arub bin Ali <span aria-hidden="true">·</span> Software Engineering student at Monash University Malaysia</p>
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
        <a href="https://github.com/arubbinali" target="_blank" rel="noreferrer" tabIndex={active ? undefined : -1}>GitHub <FiArrowUpRight aria-hidden="true" className="mg-cta-icon" /></a>
        <a href="https://www.linkedin.com/in/arubbinali/" target="_blank" rel="noreferrer" tabIndex={active ? undefined : -1}>LinkedIn <FiArrowUpRight aria-hidden="true" className="mg-cta-icon" /></a>
      </nav>
    </div>
  </section>;
}
