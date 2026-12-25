// What time it is, here and elsewhere, and what the month looks like.
import { plain } from "./map.mjs";

export const zones = () => { try { return Intl.supportedValuesOf("timeZone"); } catch { return []; } };
const city = (zone) => zone.split("/").pop().replace(/_/g, " ");
export const CITIES = ["Kuala Lumpur", "Singapore", "Jakarta", "Tokyo", "Karachi", "Dubai", "Riyadh", "Istanbul", "Cairo", "London", "Paris", "Berlin", "New York", "Los Angeles", "Sao Paulo", "Sydney"];

const offset = (zone, now) => {
  const text = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" }).formatToParts(now).find((part) => part.type === "timeZoneName").value;
  const [, sign, hours, minutes] = text.match(/([+-])(\d+):?(\d+)?/) || ["", "+", 0, 0];
  return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes || 0));
};
const apart = (minutes) => {
  if (!minutes) return "same time as here";
  const hours = Math.floor(Math.abs(minutes) / 60), rest = Math.abs(minutes) % 60;
  return `${[hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(" ")} ${minutes > 0 ? "ahead" : "behind"}`;
};

// The clock in every place with that name: { city, time, day, apart }.
export function clocks(name, now = new Date()) {
  const key = plain(name), here = Intl.DateTimeFormat().resolvedOptions().timeZone, all = zones();
  const exact = all.filter((zone) => plain(city(zone)) === key || plain(zone) === key);
  const found = exact.length ? exact : key.length > 2 ? all.filter((zone) => plain(zone).includes(key)) : [];
  return found.slice(0, 8).map((zone) => ({
    city: city(zone), zone,
    time: now.toLocaleTimeString("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }),
    day: now.toLocaleDateString("en-US", { timeZone: zone, weekday: "long", day: "numeric", month: "long" }),
    apart: apart(offset(zone, now) - offset(here, now)),
  }));
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

// The month as rows of days: { title, rows, today }. `asked` is "", "3", "march" or "march 2027".
export function month(asked = [], now = new Date()) {
  let year = now.getFullYear(), which = now.getMonth();
  for (const word of asked) {
    const named = word.length > 2 ? MONTHS.findIndex((name) => name.startsWith(word.toLowerCase())) : -1;
    if (/^\d{4}$/.test(word)) year = Number(word);
    else if (/^\d{1,2}$/.test(word) && word >= 1 && word <= 12) which = Number(word) - 1;
    else if (named >= 0) which = named;
    else if (word === "next") { which += 1; if (which > 11) { which = 0; year += 1; } } else return null;
  }
  const first = (new Date(year, which, 1).getDay() + 6) % 7, days = new Date(year, which + 1, 0).getDate();
  const cells = [...Array(first).fill(""), ...Array.from({ length: days }, (_, i) => String(i + 1))], rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return {
    title: new Date(year, which, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" }), rows,
    today: year === now.getFullYear() && which === now.getMonth() ? String(now.getDate()) : null,
  };
}
