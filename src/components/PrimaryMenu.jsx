import React from "react";
import StaggeredMenu from "../@/components/StaggeredMenu";
import { isComingSoon } from "../data/comingSoon.mjs";
import { loadTerminal, openTerminal } from "../terminal/openTerminal";
import ThemeToggle from "../theme/ThemeToggle";
import "./primaryMenu.css";
import "./siteHeader.css";

export const PRIMARY_MENU_ITEMS = [
  { label: "Light", ariaLabel: "Open Light", link: "/main", soon: isComingSoon("light") },
  { label: "My Works", ariaLabel: "View my work", link: "/works/" },
  { label: "Software", ariaLabel: "Open software", link: "/software", soon: isComingSoon("software") },
  { label: "Stats", ariaLabel: "View site statistics", link: "/stats" },
  { label: "About", ariaLabel: "Learn about me", link: "/about" },
];

const SOCIAL_ITEMS = [
  { label: "GitHub", link: "https://github.com/arubbinali" },
  { label: "Discord", link: "https://discord.gg/MhAPygZpQQ" },
];

const preload = () => { loadTerminal().catch(() => {}); };

export default function PrimaryMenu({ current = "", terminal = true }) {
  return <>
  {terminal && <button type="button" className="site-terminal-trigger" onPointerEnter={preload} onFocus={preload} onClick={openTerminal}>Terminal</button>}
  {terminal && <ThemeToggle className="is-site" />}
  <StaggeredMenu
    position="right"
    items={PRIMARY_MENU_ITEMS.map((item) => item.label.toLowerCase() === current.toLowerCase() ? { ...item, ariaLabel: `${item.ariaLabel} (current page)` } : item)}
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
    className="gateway-menu primary-menu"
  />
  </>;
}
