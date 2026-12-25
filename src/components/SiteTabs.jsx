import React, { useLayoutEffect, useRef } from "react";
import { WORKS_PAGES } from "../data/works.mjs";

// The pages of My works, in the header. One line glides to the page that is open.
export default function SiteTabs({ path }) {
  const row = useRef(null);
  useLayoutEffect(() => {
    const nav = row.current;
    const lay = () => {
      const now = nav.querySelector("[aria-current]"), line = nav.querySelector("i");
      if (!now) return;
      line.style.setProperty("--from", `${now.offsetLeft}px`);
      line.style.setProperty("--long", now.offsetWidth);
      if (nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: now.offsetLeft - (nav.clientWidth - now.offsetWidth) / 2, behavior: "smooth" });
    };
    lay();
    if (!("ResizeObserver" in window)) return undefined;
    const watch = new ResizeObserver(lay); // the window, and the font once it is there
    for (const one of [nav, ...nav.querySelectorAll("a")]) watch.observe(one);
    return () => watch.disconnect();
  }, [path]);
  return <nav className="site-tabs" aria-label="My works" ref={row} data-lenis-prevent>
    {WORKS_PAGES.map((page) => <a key={page.id} href={`/works/${page.id}`} aria-current={path === `/works/${page.id}` || path === `/works/${page.key}` ? "page" : undefined}>{page.title}</a>)}
    <i aria-hidden="true" />
  </nav>;
}
