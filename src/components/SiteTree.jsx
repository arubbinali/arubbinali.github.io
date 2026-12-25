import React, { useEffect, useMemo, useState } from "react";
import Lock from "../locks/Lock";

// The pages as the folders they lie in, one row each: `up` says how many rows above its folder is.
export function rowsOf(places) {
  const rows = [{ id: "home", name: "doaor.com", route: "/", depth: 0, way: ["home"], up: 0, count: places.filter((place) => place.route).length }];
  const inside = (id) => places.filter((place) => (place.parent || "home") === id);
  const add = (id, depth, way, from) => {
    // Folders first, then single pages, and what is locked comes last.
    const rank = (place) => (place.locked ? 2 : inside(place.id).length ? 0 : 1);
    for (const place of inside(id).sort((a, b) => rank(a) - rank(b))) {
      const at = rows.length, here = [...way, place.id];
      rows.push({ id: place.id, name: place.short || place.name, route: place.route, locked: place.locked, depth, way: here, up: at - from, count: inside(place.id).length });
      add(place.id, depth + 1, here, at);
    }
  };
  add("home", 1, ["home"], 0);
  return rows;
}

// The tree beside the list. It is the same pages once more, so only the list is read out and
// reached with the keyboard.
export default function SiteTree({ places, at, onAt, open, unlocked }) {
  const rows = useMemo(() => rowsOf(places), [places]);
  const [grown, setGrown] = useState(false); // its branches have come in
  useEffect(() => {
    if (!open) { setGrown(false); return undefined; }
    const later = window.setTimeout(() => setGrown(true), 1500);
    return () => window.clearTimeout(later);
  }, [open]);
  const way = rows.find((row) => row.id === at)?.way || [];
  return <ul className="site-tree" aria-hidden="true" data-grown={grown || undefined} data-pointed={at ? "" : undefined} onPointerLeave={() => onAt(null)}>
    {rows.map((row, i) => {
      const Row = row.route && row.depth ? "a" : "span";
      return <li key={row.id} style={{ "--depth": row.depth, "--up": row.up, "--i": i }} data-folder={row.count ? "" : undefined} data-locked={(row.locked && !unlocked) || undefined}
        data-way={way.includes(row.id) || undefined} data-under={(at && row.way.includes(at)) || undefined} data-at={row.id === at || undefined}>
        <Row className="tree-row" {...(Row === "a" && { href: row.route, tabIndex: -1 })} onPointerEnter={() => onAt(row.depth ? row.id : null)}>
          {row.name}{row.locked && <Lock open={unlocked} />}{row.count > 0 && <small>{row.count}</small>}
        </Row>
      </li>;
    })}
  </ul>;
}
