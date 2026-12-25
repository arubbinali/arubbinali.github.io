import React, { useEffect, useMemo, useState } from "react";
import { fetchTraffic } from "../data/traffic";

const NAMES = { "24h": "the last 24 hours", "7d": "the last 7 days", "30d": "the last 30 days", all: "all time" };
const LOST = "The counter cannot be reached right now.";
const text = (value) => (Number.isFinite(value) ? value.toLocaleString("en-US") : "?");

// The records count up. What was added in each hour, day or month is the difference between them.
export function columnsOf(points, range, now = new Date()) {
  const cuts = [], from = new Date(now);
  if (range === "24h") { from.setMinutes(0, 0, 0); for (let i = 23; i >= -1; i -= 1) cuts.push(new Date(from.getTime() - i * 3600e3)); }
  else if (range === "all") {
    const first = points[0] ? new Date(points[0].at * 1000) : now;
    for (let at = new Date(first.getFullYear(), first.getMonth(), 1); cuts.length < 60; at = new Date(at.getFullYear(), at.getMonth() + 1, 1)) { cuts.push(at); if (at > now) break; }
  } else { const days = range === "7d" ? 7 : 30; for (let i = days - 1; i >= -1; i -= 1) cuts.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)); }
  const upTo = (time) => { let views = points[0]?.views ?? 0; for (const point of points) { if (point.at * 1000 >= time) break; views = point.views; } return views; };
  const say = range === "24h" ? { weekday: "short", hour: "numeric" } : range === "all" ? { month: "long", year: "numeric" } : { weekday: "short", day: "numeric", month: "short" };
  return cuts.slice(0, -1).map((cut, i) => ({ name: cut.toLocaleString("en-GB", say), value: Math.max(0, upTo(cuts[i + 1].getTime()) - upTo(cut.getTime())) }));
}

// Views and visits as the Stats page has them, small enough for a line of output.
export default function Visits({ entry }) {
  const { range } = entry, [data, setData] = useState(null), [failed, setFailed] = useState(false), [at, setAt] = useState(null);
  const columns = useMemo(() => (data ? columnsOf(data.points, range) : []), [data, range]), sum = columns.reduce((all, { value }) => all + value, 0);
  useEffect(() => {
    let here = true;
    fetchTraffic(range).then((found) => { if (here) setData(found); }).catch(() => { if (here) setFailed(true); });
    return () => { here = false; };
  }, [range]);
  // What copy gives.
  useEffect(() => { entry.lines = failed ? [LOST] : data ? [`${text(data.counts.pageLoads)} views and ${text(data.counts.visits)} visits in all`, `${text(sum)} views in ${NAMES[range]}`, ...columns.map(({ name, value }) => `${name.padEnd(16)}${value}`)] : []; }, [entry, failed, data, range, columns, sum]);
  if (failed) return <p className="tm-text is-error">{LOST}</p>;
  if (!data) return <p className="tm-text is-dim tm-wait">Asking the counter</p>;
  const most = Math.max(1, ...columns.map(({ value }) => value)), one = columns[at], each = range === "24h" ? "hour" : range === "all" ? "month" : "day";
  return <div className="tm-visits">
    <p className="tm-text"><b>{text(data.counts.pageLoads)}</b> views and <b>{text(data.counts.visits)}</b> visits in all</p>
    <p className="tm-text is-dim" aria-hidden="true">{one ? <><span className="is-strong">{text(one.value)}</span> on {one.name}</> : `${text(sum)} views in ${NAMES[range]}, one column for each ${each}`}</p>
    <div className="tm-columns" role="img" aria-label={`Views in ${NAMES[range]}: ${text(sum)}, at most ${text(most)} in one ${each}.`} onPointerLeave={() => setAt(null)}>
      {columns.map(({ name, value }, i) => <i key={name + i} data-at={i === at || undefined} onPointerEnter={() => setAt(i)}><u style={{ height: `${value ? Math.max(4, value / most * 100) : 0}%`, "--i": i }} /></i>)}
    </div>
    <p className="tm-ends" aria-hidden="true"><span>{columns[0]?.name}</span><span>{columns.at(-1)?.name}</span></p>
  </div>;
}
