import React, { memo, useEffect, useRef, useState } from "react";
import { placesOf } from "../data/places.mjs";
import Lock from "../locks/Lock";
import { useLocks } from "../locks/locks";
import SiteTree from "./SiteTree";
import "./directory.css";

const PLACES = placesOf();
export const usePlaces = () => PLACES;

// Every page as a plain link, in groups, like folders. The name of a project leads to its newest
// version, and below it are all of them.
function PlaceList({ places, at, onAt, open }) {
  const by = (test) => places.filter(test), child = (parent) => by((place) => place.parent === parent);
  const page = (id) => places.find((place) => place.id === id);
  const groups = [
    ["My works", page("works"), by((place) => place.parent === "works" && !child(place.id).length)],
    ["Projects", page("projects"), child("projects")],
    ["Certifications", page("certifications"), child("certifications")],
    ["Simulator", page("simulator"), child("simulator")],
    ["This site", null, by((place) => ["about", "stats", "history"].includes(place.id))],
    [open ? "Unlocked" : "Locked", null, by((place) => place.locked)],
  ];
  const watch = (id) => ({ onPointerEnter: () => onAt(id), onFocus: () => onAt(id), "data-at": id === at || undefined });
  const versions = (place) => child(place.id).filter((one) => one.version), courses = (place) => child(place.id).filter((one) => one.course);
  return <div className="place-list" data-pointed={at ? "" : undefined} onPointerLeave={() => onAt(null)} onBlur={() => onAt(null)}>
    {groups.filter(([, , list]) => list.length).map(([title, head, list]) => <section key={title}
      data-here={at && (head?.id === at || list.some((place) => place.id === at || child(place.id).some((one) => one.id === at))) ? "" : undefined}>
      <h3>{head ? <a href={head.route} {...watch(head.id)}>{title}</a> : title}</h3>
      <ul>{list.map((place) => <li key={place.id}><a href={place.route} {...watch(place.id)}>{place.name}{place.locked && <Lock open={open} label={open ? undefined : "locked"} />}</a>
        {versions(place).length > 0 && <span className="place-versions">{versions(place).map((one) => <a key={one.id} href={one.route} aria-label={`${place.name}, ${one.name}`} {...watch(one.id)}>{one.brief}</a>)}</span>}
        {courses(place).length > 0 && <span className="place-versions"><a href={place.route.replace(`#${place.id}`, `#${place.id}-courses`)} onPointerEnter={() => onAt(place.id)} onFocus={() => onAt(place.id)}>{courses(place).length} course certificates</a></span>}</li>)}</ul>
    </section>)}
  </div>;
}

// Where the page you point at is: the folders down to it, what it is, and its address.
function Way({ places, at, open }) {
  const place = places.find((one) => one.id === at), way = [];
  for (let one = place; one; one = places.find((other) => other.id === one.parent)) way.unshift(one);
  return <div>
    <p className="place-way"><span>doaor</span>{way.map((one) => <span key={one.id}>{one.name}</span>)}</p>
    <p className="place-address"><span key={at || ""}>doaor.com{place ? place.route : "/"}{place?.locked && !open && <i><Lock />needs the password</i>}</span></p>
    <p className="place-line"><span key={at || ""}>{place ? place.line : "Point at a page to see where it is."}</span></p>
  </div>;
}

// Some of these need a line more than others. All of them lie here on top of each other, out of
// sight, so there is always room for the longest and nothing above the line ever moves.
const Rooms = memo(function Rooms({ places }) { return <div className="place-rooms">{places.map(({ id }) => <Way key={id} places={places} at={id} />)}</div>; });

// The second part of the main page: all pages of the site. It lies at the end of the scroll and
// waits there, out of sight, until there is only light. `away` lets it sink out of the way of the
// terminal.
export default function Directory({ stage, places, away }) {
  const [here, setHere] = useState(false), { open } = useLocks();
  const [at, setAt] = useState(null); // the page pointed at
  const root = useRef(null);

  useEffect(() => {
    let on = false;
    return stage.watch(() => {
      const now = stage.landed;
      if (now === on) return;
      on = now;
      setHere(now);
      if (!now) setAt(null);
    });
  }, [stage]);
  const shown = here && !away;

  return <section className="directory" id="directory" aria-label="Directory: all pages of this site" ref={root} data-here={shown || undefined} data-away={away || undefined} inert={!shown || undefined}>
    <div className="directory-room"><div className="directory-inner">
      <div className="directory-pages">
        <PlaceList places={places} at={at} onAt={setAt} open={open} />
        <div className="place-path" aria-hidden="true"><Rooms places={places} /><Way places={places} at={at} open={open} /></div>
      </div>
      <SiteTree places={places} at={at} onAt={setAt} unlocked={open} />
    </div></div>
  </section>;
}
