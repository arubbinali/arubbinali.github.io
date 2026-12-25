import React, { memo, useEffect, useMemo, useState } from "react";
import { FiArrowUpRight } from "react-icons/fi";
import Lock from "../locks/Lock";
import { at } from "./map.mjs";

// The rows one can see: `up` says how many rows above it the folder of a page is.
function rowsOf(map, open, unlocked) {
  const rows = [{ node: map, depth: 0, up: 0 }];
  const add = (node, depth, from) => node.children.forEach((kid) => {
    const row = rows.length;
    rows.push({ node: kid, depth, up: row - from, shut: kid.locked && !unlocked });
    if (open.has(kid.path) && (!kid.locked || unlocked)) add(kid, depth + 1, row);
  });
  add(map, 1, 0);
  return rows;
}

// The site beside the output, as the directory of the main page draws it. A folder goes into
// itself, a page opens. The way down to where one is lights up.
export default memo(function SiteMap({ map, path, here, act, unlocked, shown }) {
  const [open, setOpen] = useState(() => new Set(["works"]));
  useEffect(() => {
    const way = [];
    for (let node = at(map, path); node?.path; node = node.parent) way.push(node.path);
    setOpen((now) => (way.every((one) => now.has(one)) ? now : new Set([...now, ...way])));
  }, [map, path]);
  const rows = useMemo(() => rowsOf(map, open, unlocked), [map, open, unlocked]);
  const turn = (node, on) => setOpen((now) => { const next = new Set(now); if (on ?? !next.has(node.path)) next.add(node.path); else next.delete(node.path); return next; });

  const keys = (event) => {
    if (!["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    const places = [...event.currentTarget.querySelectorAll(".tm-place")], row = event.target.closest("li"), now = places.findIndex((one) => row?.contains(one));
    event.preventDefault();
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") { const one = rows[now]; if (one?.depth && one.node.children.length && !one.shut) turn(one.node, event.key === "ArrowRight"); return; }
    places[event.key === "Home" ? 0 : event.key === "End" ? places.length - 1 : Math.max(0, Math.min(places.length - 1, now + (event.key === "ArrowDown" ? 1 : -1)))]?.focus();
  };

  return <nav className="tm-map" aria-label="Map of the site" data-shown={shown || undefined} inert={!shown || undefined}><ul data-lenis-prevent onKeyDown={keys}>
    {rows.map(({ node, depth, up, shut }) => {
      const folder = node.children.length > 0 && !shut, way = depth > 0 && (path === node.path || path.startsWith(`${node.path}/`)), run = !depth ? "cd ~ && ls" : folder ? `cd ${node.path}` : `open ${node.path}`;
      const press = (event) => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (folder && depth && path === node.path) turn(node); else act.run(run);
      };
      const inside = <><span>{node.short || node.name}</span>{node.locked && depth === 1 && <Lock open={unlocked} label={unlocked ? undefined : "locked"} />}</>;
      return <li key={node.path} style={{ "--depth": depth, "--up": up }} data-folder={folder || undefined} data-way={way || undefined} data-at={path === node.path || undefined} data-shut={shut || undefined}>
        {folder && depth > 0 ? <button type="button" className="tm-ring" tabIndex={-1} aria-label={`${open.has(node.path) ? "Close" : "Open"} the folder ${node.name}`} aria-expanded={open.has(node.path)} onClick={() => turn(node)}><i /></button> : <span className="tm-ring" aria-hidden="true"><i /></span>}
        <a className="tm-place" href={node.route} title={node.short && node.short !== node.name ? node.name : undefined} onClick={press} aria-current={node.route === here ? "page" : undefined}>{inside}</a>
        {node.route === here && depth > 0 && <span className="tm-here" aria-hidden="true">here</span>}
        {folder && depth > 0 && <button type="button" className="tm-open" tabIndex={-1} aria-label={`Open ${node.name}`} title={`Open ${node.name}`} onClick={() => act.run(`open ${node.path}`)}><FiArrowUpRight aria-hidden="true" /></button>}
      </li>;
    })}
  </ul></nav>;
});
