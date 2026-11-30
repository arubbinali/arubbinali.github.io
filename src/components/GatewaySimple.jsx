import React from "react";
import LogoLoop from "../@/components/LogoLoop";
import { SiReact, SiNextdotjs, SiTypescript, SiTailwindcss } from "react-icons/si";

const TECH_LOGOS = [
  { node: <SiReact />, title: "React", href: "https://react.dev", hoverColor: "#61dafb" },
  { node: <SiNextdotjs />, title: "Next.js", href: "https://nextjs.org" },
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
    </div>
  </section>;
}
