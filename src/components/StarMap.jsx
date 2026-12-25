import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FiLock } from "react-icons/fi";
import { placesOf } from "../data/galaxy.mjs";
import { holdScroll } from "../smoothScroll";
import { DRAWN, LENGTH } from "../scene/timeline.js";
import "./starMap.css";

const loadCard = () => import("./StarCard"); // with its pictures and lists, once the galaxy is there
const StarCard = lazy(loadCard);

// Where a name can stand, best first: how far it is from its star, and how much higher or
// lower. Returns its left and top edge.
const beside = (gap, rise) => [
  [`right ${gap} ${rise}`, (w, h) => [gap, rise - h / 2]],
  [`left ${gap} ${rise}`, (w, h) => [-gap - w, rise - h / 2]],
];
const SIDES = [
  ...beside(24, 0), ...beside(20, -15), ...beside(20, 15),
  ["below", (w) => [-w / 2, 15]], ["above", (w, h) => [-w / 2, -15 - h]],
  // At the edge of a phone: under or over the star, toward the middle.
  ["below right", () => [-5, 13]], ["below left", (w) => [5 - w, 13]], ["above right", (w, h) => [-5, -13 - h]], ["above left", (w, h) => [5 - w, -13 - h]],
  ...beside(38, -8), ...beside(38, 8), ...beside(30, -28), ...beside(30, 28), ...beside(54, 0), ...beside(50, -22), ...beside(50, 22), ...beside(40, -42), ...beside(40, 42), ...beside(70, -10), ...beside(70, 34),
  ...beside(30, -44), ...beside(30, 44), ...beside(24, -60), ...beside(24, 60), ...beside(60, -54), ...beside(60, 54),
  // The last resort where many stars stand close together: farther out, on a longer line.
  ...[-76, 76, -92, 92, -110, 110].flatMap((rise) => [...beside(14, rise), ...beside(44, rise)]), ...[-20, 20, -40, 40].flatMap((rise) => beside(92, rise)),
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

// The same pages as plain links, in groups, like folders. Pointing at one shows where it is.
export function PlaceList({ places, at, onAt }) {
  const by = (test) => places.filter(test), child = (parent) => by((place) => place.parent === parent);
  const page = (id) => places.find((place) => place.id === id);
  const groups = [
    ["My works", page("works"), by((place) => place.parent === "works" && !child(place.id).length)],
    ["Projects", page("projects"), child("projects")],
    ["Certifications", page("certifications"), child("certifications")],
    ["Games", page("games"), child("games")],
    ["This site", null, by((place) => ["about", "stats", "history"].includes(place.id))],
    ["Locked", null, by((place) => place.soon)],
  ];
  const watch = (id) => ({ onPointerEnter: () => onAt(id), onFocus: () => onAt(id), "data-at": id === at || undefined });
  return <div className="place-scroll" data-lenis-prevent><div className="place-list" data-pointed={at ? "" : undefined} onPointerLeave={() => onAt(null)} onBlur={() => onAt(null)}>
    {groups.filter(([, , list]) => list.length).map(([title, head, list], i) => <section key={title} style={{ "--i": i }}
      data-here={at && (head?.id === at || list.some((place) => place.id === at)) ? "" : undefined}>
      <h3>{head ? <a href={head.route} {...watch(head.id)}>{title}</a> : title}</h3>
      <ul>{list.map((place) => <li key={place.id}>{place.route ? <a href={place.route} {...watch(place.id)}>{place.name}</a> : <span {...watch(place.id)}>{place.name}<FiLock aria-label="locked" /></span>}</li>)}</ul>
    </section>)}
  </div></div>;
}

// Where the page you point at is: the folders down to it, its address and what it is.
function Path({ places, at }) {
  const place = places.find((one) => one.id === at), way = [];
  for (let one = place; one; one = places.find((other) => other.id === one.parent)) way.unshift(one);
  const open = places.filter((one) => one.route).length;
  return <div className="place-path" aria-hidden="true">
    <p className="place-way"><span>doaor</span>{way.map((one) => <span key={one.id}>{one.name}</span>)}</p>
    <p className="place-line">{place ? place.line : `${open} pages`}</p>
    <p className="place-address">{place ? (place.route ? `doaor.com${place.route}` : "not open yet") : "doaor.com/"}</p>
  </div>;
}

// The galaxy as navigation: a button over each named star, its name, the card that opens
// when the camera has flown there, and the plain list.
export default function StarMap({ stage, places, onVisit, flat, active }) {
  const [here, setHere] = useState(false); // the galaxy is on the screen
  const [hovered, setHovered] = useState(null);
  const [open, setOpen] = useState(null);
  const [listed, setListed] = useState(false);
  const [at, setAt] = useState(null); // the page pointed at in the list
  const nodes = useRef(new Map()), tether = useRef(null), toggle = useRef(null), root = useRef(null), wish = useRef(0);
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
  // Which star a finger means: the one whose name it touched, or else the nearest one. The
  // buttons are bigger than the stars and lie on top of each other on a small screen.
  const meant = ({ clientX: x, clientY: y }, fallback) => {
    for (const [id, node] of nodes.current) {
      const name = node.dataset.state !== "quiet" && node.querySelector(".star-name").getBoundingClientRect();
      if (name && x >= name.left - 2 && x <= name.right + 2 && y >= name.top - 2 && y <= name.bottom + 2) return id;
    }
    const far = (star) => Math.hypot(star.px - x, star.py - y);
    const best = (stage.scene?.stars?.places || []).reduce((one, star) => (!one || far(star) < far(one) ? star : one), null);
    return best && far(best) < 24 ? best.id : fallback;
  };
  const go = useCallback((id) => { setListed(false); hover(null); setOpen(id); }, [hover]);

  useEffect(() => { onVisit(open ? "star" : listed ? "list" : null); }, [open, listed, onVisit]);
  useEffect(() => { stage.scene?.visit(open); }, [stage, open, here]);

  useEffect(() => {
    let on = false, wait = 0, known = null, solid = null, guest = null;
    const names = new Map(); // id → { w, h, side, out }
    let box = null; // of the card
    const measure = () => { names.clear(); solid = null; };
    document.fonts?.ready.then(measure);
    window.addEventListener("resize", measure);

    // Names never lie on top of each other. The most important ones choose first.
    const arrange = (stars, W, H) => {
      const edge = W < 721 ? 4 : 10;
      const chosen = stars.index.get(stars.pointed);
      // The chapter marks and the small type were there first. During a visit it is the card.
      if (guest !== stage.scene.guest.id) { guest = stage.scene.guest.id; solid = null; }
      if (!solid?.length) solid = (guest ? [".star-card"] : [".scene-rail", ".scene-facts", ".star-list-toggle"]).map((part) => document.querySelector(part)?.getBoundingClientRect()).filter((box) => box?.width).map((box) => ({ x: box.left, y: box.top, w: box.width, h: box.height }));
      const kin = (star) => Boolean(chosen?.links.includes(star.id));
      // They keep their places, whoever is pointed at. Only during a visit its own come first.
      const rank = (star) => (star === chosen ? 3 : guest && kin(star) ? 2 : star.main ? 1 : 0);
      const discs = stars.places.map((star) => { const half = star.main ? 9 : 5; return { own: star, x: star.px - half, y: star.py - half, w: half * 2, h: half * 2 }; });
      // The lines reach the nearest ones first, and their names light up as they do.
      const far = (star) => Math.hypot(star.at[0] - chosen.at[0], star.at[1] - chosen.at[1]);
      if (chosen) stars.places.filter(kin).sort((a, b) => far(a) - far(b)).forEach((star, i) => { nodes.current.get(star.id)?.style.setProperty("--reached", `${(i * 0.055 + DRAWN * 0.72).toFixed(2)}s`); });
      for (const star of stars.places) {
        const label = nodes.current.get(star.id)?.querySelector(".star-name");
        if (label && !names.has(star.id)) names.set(star.id, { w: label.offsetWidth, h: label.offsetHeight, side: null, out: 0, turn: 0 });
      }
      // Whoever finds no place gets an earlier turn, and all choose again.
      const settle = (loose) => {
        const taken = [...solid, ...discs], places = new Map(), turns = [...names.values()].map((name) => [name, name.turn]);
        const turn = (star) => rank(star) * 4 + (names.get(star.id)?.turn || 0);
        let left = 0;
        for (const star of [...stars.places].sort((a, b) => turn(b) - turn(a))) {
          const name = names.get(star.id);
          if (!name) continue;
          const free = ([, place]) => {
            const [dx, dy] = place(name.w, name.h), x = star.px + dx, y = star.py + dy;
            if (x < edge || y < 66 || x + name.w > W - edge || y + name.h > H - 66) return false;
            return !taken.some((t) => t.own !== star && x < t.x + t.w + 4 && x + name.w + 4 > t.x && y < t.y + t.h + 1 && y + name.h + 1 > t.y);
          };
          const best = (!loose && SIDES.find((option) => option[0] === name.side && free(option))) || SIDES.find(free) || (star === chosen ? SIDES[0] : null);
          if (!best) { name.turn += 3; left += 1; continue; }
          const [dx, dy] = best[1](name.w, name.h);
          taken.push({ x: star.px + dx, y: star.py + dy, w: name.w, h: name.h });
          places.set(star.id, best);
        }
        return { places, left, turns };
      };
      let found = settle();
      for (let i = 0; i < 9 && found.left && !guest; i += 1) { const next = settle(i > 3); if (next.left < found.left) found = next; }
      for (const [name, turn] of found.turns) name.turn = turn; // the order that worked best stays
      for (const star of stars.places) {
        const node = nodes.current.get(star.id), name = names.get(star.id);
        if (!node || !name) continue;
        const label = node.querySelector(".star-name"), lead = node.querySelector(".star-lead"), level = rank(star), best = found.places.get(star.id);
        let side = null;
        if (best) {
          const [dx, dy] = best[1](name.w, name.h), moves = best[0] !== name.side;
          // A name that shows never hops to its other side: it goes out, and comes back there.
          if (moves && node.dataset.state !== "quiet" && level < 3) name.out = 2;
          if (name.out > 0) name.out -= 1; else [side] = best;
          if (side && moves) {
            name.side = side;
            label.style.transform = `translate(${dx}px, ${dy}px)`;
            label.style.textAlign = side.includes("left") ? "right" : side.includes("right") ? "left" : "center";
            // A thin line leads from the star to its name.
            const ex = side.startsWith("right") ? dx - 5 : dx + name.w + 5, ey = dy + name.h / 2, start = star.main ? 11 : 6;
            const long = /^(left|right)/.test(side) ? Math.hypot(ex, ey) - start : 0;
            lead.style.transform = `rotate(${Math.atan2(ey, ex).toFixed(3)}rad) translateX(${start}px)`;
            lead.style.width = `${Math.max(0, long).toFixed(1)}px`;
          }
        }
        star.quiet = !side;
        const state = !side ? "quiet" : star === chosen ? "chosen" : kin(star) ? "kin" : chosen ? "dim" : "rest";
        if (node.dataset.state !== state) node.dataset.state = state;
      }
      box = guest ? document.querySelector(".star-card")?.getBoundingClientRect() : null;
    };

    // From the star that is being visited to its card.
    const tie = (stars) => {
      const line = tether.current, star = stars.index.get(stage.scene.guest.id), near = stage.scene.guest.near.value;
      if (!line) return;
      const long = star && box && near > 0.6 && box.top < star.py && box.bottom > star.py ? box.left - star.px - 16 : 0;
      line.style.opacity = long > 0 ? "1" : "0";
      if (long > 0) line.style.transform = `translate3d(${(star.px + 16).toFixed(1)}px, ${star.py.toFixed(1)}px, 0) scaleX(${(long * Math.min(1, (near - 0.6) / 0.35)).toFixed(1)})`;
    };

    const stop = stage.watch((_, dt) => {
      const { scene, p } = stage;
      if (scene?.ready && known !== places) { known = places; scene.stars.set(places); scene.visit(null); names.clear(); }
      const now = !stage.paused && (stage.kind === "flat" || (Boolean(scene?.ready) && p > LENGTH - 0.4));
      if (now !== on) { on = now; solid = null; setHere(now); if (now) loadCard().catch(() => {}); if (!now) { setOpen(null); setHovered(null); } }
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
      tie(scene.stars);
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

  // The list lies over the page, which waits below it.
  useEffect(() => { if (!active) setListed(false); }, [active]);
  useEffect(() => {
    if (!listed) return undefined;
    document.documentElement.classList.add("is-list-open");
    holdScroll(true);
    return () => {
      document.documentElement.classList.remove("is-list-open");
      setAt(null);
      if (!document.documentElement.classList.contains("is-scene-locked")) holdScroll(false);
    };
  }, [listed]);

  const place = places.find((one) => one.id === open);
  return <div className="star-map" data-here={here || undefined} data-visiting={open ? "" : undefined} ref={root}>
    <ul className="star-field" aria-label="Pages of this site" hidden={flat} inert={listed || undefined}>
      {places.map((one) => <li key={one.id} data-state="quiet" data-main={one.main || undefined} data-soon={one.soon || undefined} data-short={one.short ? "" : undefined}
        ref={(node) => { if (node) nodes.current.set(one.id, node); else nodes.current.delete(one.id); }}>
        <button type="button" className="star" aria-expanded={open === one.id}
          aria-label={`${one.name}${one.soon ? ", locked" : ""}`}
          onPointerEnter={(event) => { if (event.pointerType !== "touch") hover(one.id, hovered ? 110 : 0); }}
          onPointerLeave={() => hover(null, 110)}
          onFocus={() => hover(one.id)} onBlur={() => hover(null)}
          onClick={(event) => {
            const id = event.detail && event.nativeEvent.pointerType !== "mouse" ? meant(event, one.id) : one.id;
            if (open === id) close(); else go(id);
          }}>
          <span className="star-lead" aria-hidden="true" />
          <span className="star-name" aria-hidden="true"><span>{one.name}</span>{one.short && <span>{one.short}</span>}{one.soon && <FiLock />}</span>
        </button>
      </li>)}
    </ul>
    <button type="button" className="star-list-toggle" ref={toggle} aria-expanded={listed} aria-controls="star-list"
      onClick={() => { setOpen(null); setListed((on) => !on); }}>
      <span className="star-list-lines" aria-hidden="true"><i /><i /><i /></span>
      <span className="star-list-words"><span aria-hidden={listed || undefined}>Directory</span><span aria-hidden={!listed || undefined}>Close</span></span>
    </button>
    <nav className="star-list" id="star-list" aria-label="All pages of this site" data-open={listed || undefined} inert={!listed || undefined}>
      <PlaceList places={places} at={at} onAt={setAt} />
      <Path places={places} at={at} />
    </nav>
    <i className="star-tether" ref={tether} aria-hidden="true" style={{ opacity: 0 }} />
    <Suspense fallback={null}>{place && <StarCard place={place} places={places} onGo={go} onClose={() => close()} />}</Suspense>
  </div>;
}
