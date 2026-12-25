import React from "react";
import { useLocation } from "react-router-dom";
import PrimaryHomeLink from "./PrimaryHomeLink";
import PrimaryMenu from "./PrimaryMenu";
import ScrollBar from "./ScrollBar";
import SiteSearch from "./SiteSearch";
import SiteSky from "./SiteSky";
import SiteTabs from "./SiteTabs";
import { lockOf } from "../data/locks.mjs";
import { useLocks } from "../locks/locks";
import "../pages/gateway.css";
import "./page.css";

// Every address but these is the main page.
const PAGES = [["/works", "my works"], ["/about", "about"], ["/stats", "stats"], ["/light", "light"], ["/main", "light"], ["/software", "software"], ["/history"], ["/notes"], ["/trl"]];
const pageOf = (path) => PAGES.find(([base]) => path === base || path.startsWith(`${base}/`));
export const isInner = (path) => Boolean(pageOf(path));

// What all pages but the main one share: the clouds and the header. They lie above the routes, so
// they stay where they are while one page turns into another.
export default function SiteFrame() {
  const path = useLocation().pathname.replace(/\/+$/, "") || "/", page = pageOf(path), { open } = useLocks();
  if (!page) return null;
  const light = page[1] === "light" && (open || !lockOf(path));
  return <div className="site-frame">
    <SiteSky lamp={light && page[0] === "/main" ? "strong" : "soft"} />
    <div className="site-frame-shade" aria-hidden="true" />
    <PrimaryHomeLink />
    {path.startsWith("/works/") && <SiteTabs path={path} />}
    {page[0] !== "/trl" && <SiteSearch key={path} light={light} />}
    <PrimaryMenu current={page[1]} />
    <ScrollBar />
    {light && <div className="reading-tint" aria-hidden="true" />}
  </div>;
}
