import React from "react";
import PrimaryHomeLink from "./PrimaryHomeLink";
import PrimaryMenu from "./PrimaryMenu";
import DarkVeilPresets from "./DarkVeilPresets";
import "../pages/gateway.css";
import "./primaryShell.css";

// The shared header every page uses: DarkVeil background, the orb Home link
// and the Menu. Add the `primary-shell-host` class to the page's root element
// so the background sits behind the page content but above its base colour.
export default function PrimaryShell({ current = "", background = true }) {
  return <div className="primary-shell">
    {background && <div className="primary-shell-background" aria-hidden="true"><DarkVeilPresets /></div>}
    <PrimaryHomeLink />
    <PrimaryMenu current={current} />
  </div>;
}
