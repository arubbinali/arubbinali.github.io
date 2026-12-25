import React, { useEffect, useMemo, useRef, useState } from "react";
import { FiArrowLeft, FiArrowRight, FiArrowUpRight, FiLock, FiX } from "react-icons/fi";
import { bond, linesIn } from "../data/galaxy.mjs";
import { DOC_GROUPS, LEARNING_GROUPS } from "../data/works.mjs";
import { SITE_COMMITS } from "../generated/lightData";
import school from "../assets/places/school.webp";
import inheritance from "../assets/places/inheritance.webp";
import mathlab from "../assets/places/mathlab.webp";
import mysql from "../assets/places/mysql.webp";
import bonus from "../assets/places/bonus.webp";
import ibm from "../assets/places/ibm.webp";
import linux from "../assets/places/linux.webp";
import pcap from "../assets/places/pcap.webp";
import pcep from "../assets/places/pcep.webp";
import "./starCard.css";

const PICTURES = { school, inheritance, mathlab, mysql, bonus, ibm, linux, pcap, pcep };
const number = new Intl.NumberFormat("en-US");
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

const childrenOf = (place, places) => places.filter((other) => other.parent === place.id);
// Its own picture, or that of the first page in it that has one.
const pictureOf = (place, places) => place.picture || PICTURES[place.id] || childrenOf(place, places).map((child) => pictureOf(child, places)).find(Boolean);

// What the counters at the bottom of the page read last.
function visitsNow() {
  try {
    const counts = JSON.parse(sessionStorage.getItem("doaor-counter-preview"));
    return Number.isSafeInteger(counts?.visits) && Number.isSafeInteger(counts?.pageLoads) ? counts : null;
  } catch { return null; }
}

// A game moves, where there is room for it and nobody asked for less motion.
const mayMove = () => window.matchMedia("(min-width: 721px) and (prefers-reduced-motion: no-preference)").matches;

function Picture({ place, places }) {
  const src = pictureOf(place, places);
  return <div className="star-card-picture">
    {place.clip && mayMove()
      ? <video src={place.clip} poster={src} autoPlay muted loop playsInline disablePictureInPicture aria-hidden="true" />
      : <img src={src} alt="" decoding="async" />}
  </div>;
}

// Pages without a picture show how much is in them.
const COUNTS = {
  docs: [number.format(DOC_GROUPS.reduce((sum, group) => sum + Number((linesIn(group) || "0").replace(/,/g, "")), 0)), "lines"],
  learningsources: [LEARNING_GROUPS.reduce((sum, group) => sum + group.items.length, 0), "sources"],
};

function Tiles({ list, places, onGo }) {
  return <ul className="star-card-tiles" data-many={list.length > 2 || undefined}>
    {list.map((child) => {
      const src = pictureOf(child, places), inside = childrenOf(child, places).length;
      return <li key={child.id}><button type="button" onClick={() => onGo(child.id)}>
        <span className="star-card-thumb">{src ? <img src={src} alt="" decoding="async" /> : COUNTS[child.id] && <span className="star-card-count"><b>{COUNTS[child.id][0]}</b>{COUNTS[child.id][1]}</span>}</span>
        <span className="star-card-tile-name">{child.short || child.name}{inside > 0 && <i>{inside}</i>}</span>
      </button></li>;
    })}
  </ul>;
}

function Rows({ rows }) {
  return <dl className="star-card-facts">{rows.map(([name, fact]) => <div key={name}><dt>{name}</dt><dd>{fact}</dd></div>)}</dl>;
}

// The part that is different for every kind of page.
function Inside({ place, places, onGo }) {
  const visits = useMemo(() => (place.id === "stats" ? visitsNow() : null), [place]);
  if (place.id === "docs") return <Rows rows={DOC_GROUPS.map((group) => [group.title, `${linesIn(group)} lines`])} />;
  if (place.id === "learningsources") return <Rows rows={LEARNING_GROUPS.map((group) => [group.title, group.items.map(([name]) => name).join(", ")])} />;
  if (place.id === "history") return <ol className="star-card-log">
    {SITE_COMMITS.slice(0, 4).map((commit) => <li key={commit.hash}><time dateTime={commit.date}>{day.format(new Date(commit.date))}</time><span>{commit.message.replace(/^\w+: /, "")}</span></li>)}
  </ol>;
  if (visits) return <dl className="star-card-numbers">
    <div><dd>{number.format(visits.visits)}</dd><dt>Visits</dt></div><div><dd>{number.format(visits.pageLoads)}</dd><dt>Page loads</dt></div>
  </dl>;
  const children = childrenOf(place, places);
  if (children.length > 1) return <Tiles list={children} places={places} onGo={onGo} />;
  return place.facts.length > 0 ? <Rows rows={place.facts} /> : null;
}

export default function StarCard({ place, places, onGo, onClose }) {
  const card = useRef(null), [pull, setPull] = useState(0), from = useRef(null);
  useEffect(() => { card.current.scrollTop = 0; card.current.focus({ preventScroll: true }); }, [place]);

  const at = places.indexOf(place), step = (by) => onGo(places[(at + by + places.length) % places.length].id);
  const way = [];
  for (let one = places.find((other) => other.id === place.parent); one; one = places.find((other) => other.id === one.parent)) way.unshift(one);
  const children = childrenOf(place, places);
  const kin = places.filter((other) => place.links.includes(other.id) && other.parent !== place.id && other.id !== place.parent);
  const own = !place.soon && !children.length && pictureOf(place, places);

  // On a phone the card is a sheet: pulled down far enough, it goes.
  const touch = {
    onTouchStart: (event) => { from.current = window.innerWidth <= 720 && card.current.scrollTop <= 0 ? event.touches[0].clientY : null; },
    onTouchMove: (event) => { if (from.current !== null) setPull(Math.max(0, event.touches[0].clientY - from.current)); },
    onTouchEnd: () => { if (pull > 90) onClose(); setPull(0); from.current = null; },
  };

  return <article className="star-card" role="dialog" aria-label={place.name} ref={card} tabIndex={-1} data-lenis-prevent
    data-pulled={pull > 0 || undefined} style={pull ? { transform: `translateY(${pull}px)` } : undefined} {...touch}
    onKeyDown={(event) => {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") { event.preventDefault(); step(event.key === "ArrowRight" ? 1 : -1); }
    }}>
    <button type="button" className="star-card-close" aria-label="Close" onClick={onClose}><FiX aria-hidden="true" /></button>
    <div className="star-card-page" key={place.id}>
      {own && <Picture place={place} places={places} />}
      <div className="star-card-text">
        <nav className="star-card-way" aria-label="Where this is">
          <span>doaor</span>{way.map((one) => <button key={one.id} type="button" onClick={() => onGo(one.id)}>{one.name}</button>)}
        </nav>
        <h2>{place.soon && <FiLock aria-hidden="true" />}{place.name}</h2>
        <p>{place.line}</p>
        {place.route && <div className="star-card-links mg-cta">
          <a className="mg-cta-primary" href={place.route}>{place.kind === "Game" ? "Play" : "Open"} <FiArrowRight aria-hidden="true" className="mg-cta-icon" /></a>
          {place.source && <a href={place.source} target="_blank" rel="noreferrer">GitHub <FiArrowUpRight aria-hidden="true" className="mg-cta-icon" /></a>}
          {place.proof && <a href={place.proof} target="_blank" rel="noreferrer">Credential <FiArrowUpRight aria-hidden="true" className="mg-cta-icon" /></a>}
        </div>}
        <Inside place={place} places={places} onGo={onGo} />
        {kin.length > 0 && <div className="star-card-kin">
          <h3>Connected to</h3>
          <ul>{kin.map((other) => <li key={other.id}><button type="button" onClick={() => onGo(other.id)}>
            <span>{other.short || other.name}</span><small>{bond(place, other)}</small><FiArrowRight aria-hidden="true" />
          </button></li>)}</ul>
        </div>}
      </div>
    </div>
    <footer className="star-card-steps">
      <button type="button" aria-label="The star before" onClick={() => step(-1)}><FiArrowLeft aria-hidden="true" /></button>
      <span>{at + 1} / {places.length}</span>
      <button type="button" aria-label="The next star" onClick={() => step(1)}><FiArrowRight aria-hidden="true" /></button>
    </footer>
  </article>;
}
