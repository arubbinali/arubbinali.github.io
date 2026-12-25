import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FiArrowRight, FiArrowUpRight, FiX } from "react-icons/fi";
import { placesOf } from "../data/galaxy.mjs";
import { glideTo } from "../smoothScroll";
import { LENGTH } from "../scene/timeline.js";
import "./starMap.css";

const GAP = 20; // from a star to its name

// Where a name can stand, best first. Returns its left and top edge.
const SIDES = [
  ["right", (w, h) => [GAP, -h / 2]],
  ["left", (w, h) => [-GAP - w, -h / 2]],
  ["below", (w) => [-w / 2, GAP - 3]],
  ["above", (w, h) => [-w / 2, -GAP + 3 - h]],
  ["below right", () => [GAP - 8, GAP - 10]],
  ["above right", (w, h) => [GAP - 8, -GAP + 10 - h]],
  ["below left", (w) => [-GAP + 8 - w, GAP - 10]],
  ["above left", (w, h) => [-GAP + 8 - w, -GAP + 10 - h]],
];

export function usePlaces() {
  const [games, setGames] = useState([]);
  useEffect(() => {
    const ask = new AbortController();
    fetch("/games/games.json", { signal: ask.signal }).then((answer) => (answer.ok ? answer.json() : [])).then((list) => setGames(Array.isArray(list) ? list : [])).catch(() => {});
    return () => ask.abort();
  }, []);
  return useMemo(() => placesOf(games), [games]);
}

// The same pages as plain links, in groups.
export function PlaceList({ places }) {
  const by = (test) => places.filter(test), child = (parent) => by((place) => place.parent === parent);
  const page = (id) => places.find((place) => place.id === id);
  const groups = [
    ["My works", page("works"), by((place) => place.parent === "works" && !child(place.id).length)],
    ["Projects", page("projects"), child("projects")],
    ["Certifications", page("certifications"), child("certifications")],
    ["Games", page("games"), child("games")],
    ["This site", null, by((place) => ["about", "stats", "history"].includes(place.id))],
    ["Coming soon", null, by((place) => place.soon)],
  ];
  return <div className="place-list">
    {groups.filter(([, , list]) => list.length).map(([title, head, list]) => <section key={title}>
      <h3>{head ? <a href={head.route}>{title}</a> : title}</h3>
      <ul>{list.map((place) => <li key={place.id}>{place.route ? <a href={place.route}>{place.name}</a> : <span>{place.name}</span>}</li>)}</ul>
    </section>)}
  </div>;
}

function StarCard({ place, places, onGo, onClose }) {
  const card = useRef(null);
  useEffect(() => { card.current?.focus({ preventScroll: true }); }, [place]);
  const kin = places.filter((other) => place.links.includes(other.id)).sort((a, b) => (b.parent === place.id) - (a.parent === place.id));
  const facts = [place.kind || (place.soon ? "Section" : "Page"), place.when, place.kind && place.tools.join(", ")].filter(Boolean);
  return <article className="star-card" role="dialog" aria-label={place.name} ref={card} tabIndex={-1}>
    <button type="button" className="star-card-close" aria-label="Close" onClick={onClose}><FiX aria-hidden="true" /></button>
    <p className="star-card-facts">{facts.join(" · ")}</p>
    <h2>{place.name}</h2>
    <p>{place.line}</p>
    {place.route && <div className="star-card-links mg-cta">
      <a className="mg-cta-primary" href={place.route}>{place.kind === "Game" ? "Play" : "Open"} <FiArrowRight aria-hidden="true" className="mg-cta-icon" /></a>
      {place.source && <a href={place.source} target="_blank" rel="noreferrer">GitHub <FiArrowUpRight aria-hidden="true" className="mg-cta-icon" /></a>}
    </div>}
    {kin.length > 0 && <div className="star-card-kin">
      <h3>Related</h3>
      <ul>{kin.map((other) => <li key={other.id}><button type="button" onClick={() => onGo(other.id)}>{other.name}</button></li>)}</ul>
    </div>}
  </article>;
}

// The galaxy as navigation: a button over each named star, its name, the card that opens
// when the camera has flown there, and the plain list.
export default function StarMap({ stage, places, onVisit, flat }) {
  const [here, setHere] = useState(false); // the galaxy is on the screen
  const [hovered, setHovered] = useState(null);
  const [open, setOpen] = useState(null);
  const [listed, setListed] = useState(false);
  const nodes = useRef(new Map()), toggle = useRef(null), root = useRef(null), wish = useRef(0);
  const pointed = hovered || open;

  // Whoever only passes over a star on the way to another one does not mean it.
  const hover = useCallback((id, after = 0) => {
    window.clearTimeout(wish.current);
    if (after) wish.current = window.setTimeout(() => setHovered(id), after); else setHovered(id);
  }, []);
  useEffect(() => () => window.clearTimeout(wish.current), []);

  const close = useCallback((refocus = true) => {
    setOpen((id) => {
      if (id && refocus) nodes.current.get(id)?.querySelector("button")?.focus({ preventScroll: true });
      return null;
    });
    hover(null);
  }, [hover]);
  const go = useCallback((id) => { setListed(false); hover(null); setOpen(id); }, [hover]);

  useEffect(() => { onVisit(open ? "star" : listed ? "list" : null); }, [open, listed, onVisit]);
  useEffect(() => { stage.scene?.visit(open); }, [stage, open, here]);

  useEffect(() => {
    let on = false, wait = 0, known = null, solid = null, guest = null;
    const names = new Map(); // id → { w, h, side, out }
    const measure = () => { names.clear(); solid = null; };
    document.fonts?.ready.then(measure);
    window.addEventListener("resize", measure);

    // Names never lie on top of each other. The most important ones choose first.
    const arrange = (stars, W, H) => {
      const chosen = stars.index.get(stars.pointed);
      // The chapter marks and the small type were there first. During a visit it is the card.
      if (guest !== stage.scene.guest.id) { guest = stage.scene.guest.id; solid = null; }
      if (!solid?.length) solid = (guest ? [".star-card"] : [".scene-rail", ".scene-facts", ".star-list-toggle"]).map((part) => document.querySelector(part)?.getBoundingClientRect()).filter((box) => box?.width).map((box) => ({ x: box.left, y: box.top, w: box.width, h: box.height }));
      const rank = (star) => (star === chosen ? 3 : chosen?.links.includes(star.id) ? 2 : star.main ? 1 : 0);
      const wants = (star) => (chosen ? rank(star) >= 2 : star.main || star.soon);
      const taken = [...solid, ...stars.places.filter(wants).map((star) => ({ own: star, x: star.px - 10, y: star.py - 10, w: 20, h: 20 }))];
      for (const star of [...stars.places].sort((a, b) => rank(b) - rank(a))) {
        const node = nodes.current.get(star.id);
        if (!node) continue;
        const label = node.querySelector(".star-name");
        if (!names.has(star.id)) names.set(star.id, { w: label.offsetWidth, h: label.offsetHeight, side: null, out: 0 });
        const name = names.get(star.id), level = rank(star);
        let side = null;
        if (wants(star)) {
          const free = ([, place]) => {
            const [dx, dy] = place(name.w, name.h), x = star.px + dx, y = star.py + dy;
            if (x < 12 || y < 70 || x + name.w > W - 12 || y + name.h > H - 80) return false;
            return !taken.some((t) => t.own !== star && x < t.x + t.w + 6 && x + name.w + 6 > t.x && y < t.y + t.h + 2 && y + name.h + 2 > t.y);
          };
          const best = SIDES.find((option) => option[0] === name.side && free(option)) || SIDES.find(free) || (level === 3 ? SIDES[0] : null);
          if (best) {
            const [dx, dy] = best[1](name.w, name.h), moves = best[0] !== name.side;
            taken.push({ x: star.px + dx, y: star.py + dy, w: name.w, h: name.h });
            // A name that shows never hops to its other side: it goes out, and comes back there.
            if (moves && node.dataset.state !== "quiet" && level < 3) name.out = 2;
            if (name.out > 0) name.out -= 1; else [side] = best;
            if (side && moves) {
              name.side = side;
              label.style.transform = `translate(${dx}px, ${dy}px)`;
              label.style.textAlign = side.includes("left") ? "right" : side.includes("right") ? "left" : "center";
            }
          }
        }
        star.quiet = !side;
        const state = !side ? "quiet" : level === 3 ? "chosen" : level === 2 ? "kin" : "rest";
        if (node.dataset.state !== state) node.dataset.state = state;
      }
    };

    const stop = stage.watch((_, dt) => {
      const { scene, p } = stage;
      if (scene?.ready && known !== places) { known = places; scene.stars.set(places); scene.visit(null); names.clear(); }
      const now = !stage.paused && (stage.kind === "flat" || (Boolean(scene?.ready) && p > LENGTH - 0.4));
      if (now !== on) { on = now; solid = null; setHere(now); if (!now) { setOpen(null); setHovered(null); setListed(false); } }
      if (!on || !scene?.ready) return;
      if (p < LENGTH - 0.14) setOpen(null);
      const W = window.innerWidth, H = scene.height;
      wait -= dt;
      const sorting = wait <= 0 || arrange.last !== scene.stars.pointed;
      for (const star of scene.stars.places) {
        star.px = (star.x + 1) * W / 2; star.py = (1 - star.y) * H / 2;
        // Only what has moved enough to be seen. A star that shows no name is only there to
        // be pointed at, and need not keep up with every picture.
        if ((star.quiet && !sorting) || Math.abs(star.px - star.x0) + Math.abs(star.py - star.y0) < 0.2) continue;
        const node = nodes.current.get(star.id);
        if (node) { node.style.transform = `translate3d(${star.px.toFixed(1)}px, ${star.py.toFixed(1)}px, 0)`; star.x0 = star.px; star.y0 = star.py; }
      }
      if (!sorting) return;
      wait = 0.2; arrange.last = scene.stars.pointed;
      arrange(scene.stars, W, H);
    });
    return () => { stop(); window.removeEventListener("resize", measure); };
  }, [stage, places]);

  useEffect(() => { stage.scene?.stars.point(pointed); }, [stage, pointed, here]);

  // Escape, or a click into empty space, goes back out.
  useEffect(() => {
    if (!open && !listed) return undefined;
    const key = (event) => {
      if (event.key !== "Escape" || document.querySelector(".primary-menu[data-open]")) return;
      if (listed) { setListed(false); toggle.current?.focus(); } else close();
    };
    const press = (event) => { if (open && !event.target.closest(".star-card, .star, .star-list, .star-list-toggle")) close(false); };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", press);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", press); };
  }, [open, listed, close]);

  const place = places.find((one) => one.id === open);
  return <div className="star-map" data-here={here || undefined} data-visiting={open ? "" : undefined} ref={root}>
    <ul className="star-field" aria-label="Pages of this site" hidden={flat} inert={listed || undefined}>
      {places.map((one) => <li key={one.id} data-state="quiet" data-main={one.main || undefined} data-soon={one.soon || undefined}
        ref={(node) => { if (node) nodes.current.set(one.id, node); else nodes.current.delete(one.id); }}>
        <button type="button" className="star" aria-expanded={open === one.id}
          aria-label={`${one.name}${one.soon ? ", coming soon" : ""}`}
          onPointerEnter={(event) => { if (event.pointerType !== "touch") hover(one.id, hovered ? 110 : 0); }}
          onPointerLeave={() => hover(null, 110)}
          onFocus={() => hover(one.id)} onBlur={() => hover(null)}
          onClick={() => { if (open === one.id) close(); else go(one.id); }}>
          <span className="star-name" aria-hidden="true">{one.name}{one.soon && <small>coming soon</small>}</span>
        </button>
      </li>)}
    </ul>
    <button type="button" className="star-list-toggle" ref={toggle} aria-expanded={listed} aria-controls="star-list"
      onClick={() => { setOpen(null); setListed((on) => !on); if (!flat && stage.p < LENGTH - 0.2) glideTo(stage.scrollTop(LENGTH), 0.9); }}>
      {flat ? (listed ? "Close" : "All pages") : listed ? "Back to the stars" : "Show as a list"}</button>
    <nav className="star-list" id="star-list" aria-label="Pages of this site, as a list" hidden={!listed}><PlaceList places={places} /></nav>
    {place && <StarCard place={place} places={places} onGo={go} onClose={() => close()} />}
  </div>;
}
