// Sections that are visible but not open yet. Remove an id to open it again:
// the menu, terminal, search, routes and page previews all read this list.
export const COMING_SOON = ["light", "software"];

const PATHS = { light: ["/main", "/light"], software: ["/software"] };

export const isComingSoon = (id) => COMING_SOON.includes(id);

// The id of the locked section a path belongs to, or null when it is open.
export function lockedSection(path) {
  const clean = String(path || "").split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  return COMING_SOON.find((id) => (PATHS[id] || []).some((base) => clean === base || clean.startsWith(`${base}/`))) || null;
}
