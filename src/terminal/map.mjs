// The site as folders: what ls, cd and open go by, and the map beside the terminal. All of it
// comes from the lists the pages use themselves.
import { placesOf } from "../data/places.mjs";
import { CERTIFICATIONS, DOC_GROUPS, WORKS_PAGES } from "../data/works.mjs";
import { LIGHT_PAGES } from "./site.mjs";

// How a name is compared: "My works", "my-works" and "myworks" are the same.
export const plain = (text) => String(text || "").toLowerCase().replace(/\.html$/, "").replace(/[^\p{L}\p{N}]+/gu, "");

// `texts` is what is in Light.
export function mapOf(texts = LIGHT_PAGES) {
  const map = { id: "", name: "doaor.com", line: "The main page.", route: "/", path: "", parent: null, children: [], also: [] };
  const known = new Map([["", map]]);
  const add = (parent, { id, name, short, line, route, locked, also = [] }) => {
    const node = { id, name, short, line, route, parent, path: parent.path ? `${parent.path}/${id}` : id, locked: Boolean(locked || parent.locked), also, children: [] };
    parent.children.push(node);
    return node;
  };
  for (const place of placesOf()) {
    const short = { learningsources: ["learning", ["learningsources", "sources"]], simulator: ["simulator", ["games", "game", "flight simulator"]] }[place.id];
    const name = place.parent === "certifications" ? CERTIFICATIONS.find((one) => one.id === place.id).title : place.name;
    known.set(place.id, add(known.get(place.parent || ""), { ...place, name, id: short ? short[0] : place.version || place.course || place.id, also: short ? short[1] : [place.brief || place.name] }));
  }
  const page = WORKS_PAGES.find(({ key }) => key === "about");
  add(known.get("works"), { id: page.key, name: page.title, line: page.summary, route: `/works/${page.id}` });
  for (const { id, title, note, versions = [] } of DOC_GROUPS) {
    const of = id.replace(/-docs$/, "").replace(/^gui$/, "mathlab");
    const group = add(known.get("docs"), { id: of, name: title, short: known.get(of)?.short, line: note, route: `/works/docs.html#${id}`, also: [id] });
    for (const one of versions) add(group, { id: one.id, name: one.name, line: one.note || note, route: `/works/docs.html#${id}-${one.id}` });
  }
  for (const text of texts) add(known.get("light"), text);
  return map;
}

const fits = (node, key) => plain(node.id) === key || plain(node.name) === key || plain(node.short) === key || node.also.some((one) => plain(one) === key);

function walk(from, parts) {
  let node = from;
  for (const part of parts) {
    if (part === "." || !part) continue;
    node = part === ".." ? node.parent || node : node.children.find((child) => fits(child, plain(part)));
    if (!node) return null;
  }
  return node;
}

// The folder a path like "works/projects" stands for.
export const at = (map, path) => walk(map, String(path || "").split("/")) || map;

// Every page, those near the top first.
export function everything(map) {
  const all = [];
  for (let row = map.children; row.length; row = row.flatMap((node) => node.children)) all.push(...row);
  return all;
}

// The page an address belongs to.
export function pageAt(map, address) {
  const clean = String(address || "").replace(/^(https?:\/\/)?(www\.)?doaor\.com/i, "").replace(/\/+$/, "") || "/";
  return [map, ...everything(map)].find((node) => (node.route.replace(/\/+$/, "") || "/") === clean) || null;
}

// What somebody means by "projects", "../games", "works/docs", "/stats" or "My works": first as a
// path from where they are, then from the top, then any page of that name, the nearest first.
export function seek(map, path, text) {
  const said = String(text || "").trim();
  if (!said) return null;
  if (/^(~|\/|\\|[a-z]:\\?)$/i.test(said)) return map;
  const parts = said.replace(/^(~|[a-z]:)(?=[\\/])/i, "").split(/[\\/]+/), top = /^[~\\/]|^[a-z]:/i.test(said);
  const node = (top ? null : walk(at(map, path), parts)) || walk(map, parts) || pageAt(map, said);
  if (node) return node;
  const key = plain(said), all = everything(map);
  if (!key) return null;
  const begins = key.length > 2 ? all.filter((one) => plain(one.id).startsWith(key) || plain(one.name).startsWith(key)) : [];
  const named = all.find((one) => fits(one, key)) || (new Set(begins.map((one) => one.id)).size === 1 ? begins[0] : null);
  if (named) return named;
  // A project and the year of one of its versions: "mathlab 2023", "mathlab/2023" or "Query Visualizer, September 2024".
  const [, project, year] = /^(.+?)(?:,?\s+(?:[a-z]+\s+)?|\/)(\d{4})$/i.exec(said) || [];
  return (year && seek(map, path, project)?.children.find((one) => one.id === year)) || null;
}
