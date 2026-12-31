import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import LogoLoop from "../@/components/LogoLoop";
import { Link } from "react-router-dom";
import { SiCplusplus, SiJavascript, SiLinux, SiPython, SiReact, SiTailwindcss, SiTypescript } from "react-icons/si";
import { FaJava } from "react-icons/fa6";
import { FiArrowRight, FiArrowUpRight } from "react-icons/fi";
import { headingOf } from "../dust/heading";
import "./dustText.css";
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

const DOCKED = 0.84; // size of the buttons at the bottom of the screen
const HEADER = 29; // and of the word at the top, in pixels
const tight = window.matchMedia("(max-width: 900px), (max-height: 520px)");
const ease = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

// Whether this is a phone's screen, also after it has been turned.
const phone = window.matchMedia("(max-width: 720px)");
const watchPhone = (tell) => { phone.addEventListener("change", tell); return () => phone.removeEventListener("change", tell); };
const useSmall = () => useSyncExternalStore(watchPhone, () => phone.matches);

// The heading with the tech logo loop and the buttons under it. Scrolling takes it apart:
// the heading goes to the top of the screen and the buttons to the bottom.
export default function GatewaySimple({ active = true, stage }) {
  const root = useRef(null), brand = useRef(null), word = useRef(null), logos = useRef(null), cta = useRef(null);
  const [docked, setDocked] = useState(false);

  useEffect(() => {
    const node = root.current;
    let dock = -1, half = 0;
    const toggle = node.closest("main").querySelector(".directory-toggle");
    const measure = () => {
      if (!brand.current) return; // the page is on its way out
      const middle = (el) => el.offsetTop + el.offsetHeight / 2;
      const nav = cta.current.firstElementChild, row = nav.offsetWidth * DOCKED;
      half = (cta.current.offsetTop + cta.current.offsetHeight - brand.current.offsetTop) / 2;
      node.style.setProperty("--brand-dy", `${44 - middle(brand.current)}px`);
      // On the line of Stats and the button to the directory (--foot), in the middle of the screen
      // as long as that button leaves the room.
      const { bottom, right } = window.getComputedStyle(toggle), foot = node.clientHeight - parseFloat(bottom), beside = node.clientWidth - parseFloat(right) - toggle.offsetWidth - 20;
      node.style.setProperty("--cta-dx", `${Math.min(0, beside - (node.clientWidth + row) / 2)}px`);
      node.style.setProperty("--cta-dy", `${foot - middle(cta.current) - (middle(nav) - cta.current.offsetHeight / 2) * DOCKED}px`);
    };
    const size = new ResizeObserver(measure);
    [node, brand.current, logos.current, cta.current, toggle].forEach((el) => size.observe(el));
    const stop = stage.watch(() => {
      const next = ease((stage.p - 0.04) / 0.5);
      const there = next === 0 || next === 1;
      if (Math.abs(next - dock) > (there ? 0 : 0.0005)) {
        dock = next;
        for (const { current } of [brand, logos, cta]) current.style.setProperty("--dock", dock.toFixed(4));
        // On its way to the top the word gets as small as the header. Phones only fade it out.
        const full = parseFloat(window.getComputedStyle(word.current).fontSize), dust = headingOf(word.current), small = tight.matches ? 1 : 1 + (HEADER / full - 1) * dock;
        dust?.shrink(small);
        word.current.style.scale = dust && !dust.none ? "" : small; // letters, where there is no dust
        node.toggleAttribute("data-moving", !there);
        setDocked(dock > 0.5);
      }
      // The line of dust leaves room for the words.
      const { scene } = stage;
      if (scene?.ready) scene.u.gap.value = (half / window.innerHeight) * 2 * scene.u.plane.value.y * Math.max(0, 1 - dock * 1.6);
    });
    return () => { stop(); size.disconnect(); };
  }, [stage]);

  const small = useSmall();
  return <section
    ref={root}
    className={`mg-index${active ? "" : " is-inactive"}${docked ? " is-docked" : ""}`}
    aria-hidden={!active}
    inert={!active || undefined}>
    <div className="mg-index-inner">
      <div className="mg-brand-wrap" ref={brand}><h1 className="mg-brand in-dust" ref={word}>doaor</h1></div>
      <div className="mg-dock-logos" ref={logos}><div className="mg-logos">
        <LogoLoop
          logos={TECH_LOGOS}
          speed={active && !docked ? 100 : 0}
          direction="left"
          logoHeight={small ? 32 : 48}
          gap={small ? 40 : 56}
          hoverSpeed={0}
          scaleOnHover
          ariaLabel="Technology stack"
        />
      </div></div>
      <div className="mg-dock-cta" ref={cta}><nav className="mg-cta" aria-label="Start here">
        <a className="mg-cta-fly" href="/simulator/" tabIndex={active ? undefined : -1}>Simulator <FiArrowRight aria-hidden="true" className="mg-cta-icon" /></a>
        <Link to="/about" tabIndex={active ? undefined : -1}>About <FiArrowRight aria-hidden="true" className="mg-cta-icon" /></Link>
        <Link to="/works/projects.html" tabIndex={active ? undefined : -1}>View my works <FiArrowRight aria-hidden="true" className="mg-cta-icon" /></Link>
        <a href="https://github.com/arubbinali" target="_blank" rel="noreferrer" tabIndex={active ? undefined : -1}>GitHub <FiArrowUpRight aria-hidden="true" className="mg-cta-icon" /></a>
        <a href="https://www.linkedin.com/in/arubbinali/" target="_blank" rel="noreferrer" tabIndex={active ? undefined : -1}>LinkedIn <FiArrowUpRight aria-hidden="true" className="mg-cta-icon" /></a>
      </nav></div>
    </div>
  </section>;
}
