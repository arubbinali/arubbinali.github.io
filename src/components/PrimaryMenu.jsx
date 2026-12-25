import React from "react";
import { useLocation } from "react-router-dom";
import StaggeredMenu from "../@/components/StaggeredMenu";
import { isLocked } from "../data/locks.mjs";
import Lock from "../locks/Lock";
import { useLocks } from "../locks/locks";
import { loadTerminal, openTerminal } from "../terminal/openTerminal";
import ThemeToggle from "../theme/ThemeToggle";
import "./primaryMenu.css";
import "./siteHeader.css";

const ITEMS = [
  { label: "Light", ariaLabel: "Open Light", link: "/main", locked: isLocked("light") },
  { label: "My Works", ariaLabel: "View my work", link: "/works/" },
  { label: "Software", ariaLabel: "Open software", link: "/software", locked: isLocked("software") },
  { label: "Stats", ariaLabel: "View site statistics", link: "/stats" },
  { label: "About", ariaLabel: "Learn about me", link: "/about" },
];

const SOCIAL_ITEMS = [
  { label: "GitHub", link: "https://github.com/arubbinali" },
  { label: "Discord", link: "https://discord.gg/MhAPygZpQQ" },
];

const preload = () => { loadTerminal().catch(() => {}); };

export default function PrimaryMenu({ current = "", terminal = true }) {
  const { open } = useLocks(), page = useLocation().pathname;
  const items = ITEMS.map(({ locked, ...item }) => {
    const note = [item.label.toLowerCase() === current.toLowerCase() && "current page", locked && !open && "locked"].filter(Boolean).join(", ");
    return { ...item, ...(note && { ariaLabel: `${item.ariaLabel} (${note})` }), ...(locked && { mark: <Lock open={open} /> }) };
  });
  return <>
  {terminal && <button type="button" className="site-terminal-trigger" onPointerEnter={preload} onFocus={preload} onClick={openTerminal}>Terminal</button>}
  {terminal && <ThemeToggle className="is-site" />}
  <StaggeredMenu
    position="right"
    items={items}
    socialItems={SOCIAL_ITEMS}
    displaySocials
    displayItemNumbering
    menuButtonColor="#fff"
    openMenuButtonColor="#fff"
    changeMenuColorOnOpen
    colors={["transparent", "transparent"]}
    logoUrl=""
    accentColor="#00ffee"
    isFixed
    page={page}
    className="gateway-menu primary-menu"
  />
  </>;
}
