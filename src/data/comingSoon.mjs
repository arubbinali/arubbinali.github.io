// Sections that are visible but not open yet. Remove an id to open it again:
// the menu, terminal, search, routes and page previews all read this list.
export const COMING_SOON = ["light", "software"];

const PATHS = { light: ["/main", "/light"], software: ["/software"] };

// Only on the development server of this computer: /light?preview shows the locked sections in that
// tab. The build that visitors get does not contain this, so there they stay locked.
const previewing = () => {
  if (process.env.NODE_ENV !== "development" || typeof window === "undefined") return false;
  if (new URLSearchParams(window.location.search).has("preview")) window.sessionStorage.setItem("doaor-preview", "1");
  return window.sessionStorage.getItem("doaor-preview") === "1";
};

export const isComingSoon = (id) => COMING_SOON.includes(id) && !previewing();

// The id of the locked section a path belongs to, or null when it is open.
export function lockedSection(path) {
  const clean = String(path || "").split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  return COMING_SOON.filter(isComingSoon).find((id) => (PATHS[id] || []).some((base) => clean === base || clean.startsWith(`${base}/`))) || null;
}
