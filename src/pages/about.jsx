import React, { useEffect, useRef } from "react";
import { FiArrowUpRight, FiMail } from "react-icons/fi";
import { SiDiscord, SiGithub } from "react-icons/si";
import { FaLinkedinIn } from "react-icons/fa6";
import { PageFoot, PageHead, Pill, useRise } from "../components/Page";
import "./about.css";

const LINKS = [
  ["Discord", "Join the community", "https://discord.gg/MhAPygZpQQ", SiDiscord],
  ["GitHub", "arubbinali", "https://github.com/arubbinali", SiGithub],
  ["LinkedIn", "arubbinali", "https://www.linkedin.com/in/arubbinali", FaLinkedinIn],
  ["Mail", "arubbinali@outlook.com", "mailto:arubbinali@outlook.com", FiMail],
];

export default function About() {
  const page = useRef(null);
  useRise(page);
  useEffect(() => { document.title = "About | doaor"; }, []);
  return <main className="page about" id="top" ref={page}>
    <PageHead title="About this space" />
    <div className="page-body about-body">
      <div data-rise="">
        <p className="about-line">I&apos;m currently studying engineering and use this site for da&apos;wah, showcasing some of my work, and sharing ideas actually worth reading.</p>
        <div className="pills"><Pill main href="/works/">Explore my works</Pill><Pill href="/works/certifications.html">Certifications</Pill></div>
      </div>
      <nav className="about-links" aria-label="Social links" data-rise="" style={{ "--i": 1 }}>{LINKS.map(([name, line, href, Icon]) => <a key={name} href={href} {...(href.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}>
        <Icon aria-hidden="true" /><strong>{name}</strong><span>{line}</span><FiArrowUpRight aria-hidden="true" />
      </a>)}</nav>
    </div>
    <PageFoot />
  </main>;
}
