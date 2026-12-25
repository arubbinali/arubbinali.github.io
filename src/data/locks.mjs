// The pages behind the password. Take an id out of LOCKED and that page is open for everybody: the
// menu, terminal, search, directory, routes and page previews all read this list.
export const LOCKED = ["light", "software", "notes", "trl"];

const PAGES = {
  light: { name: "Light", route: "/main", paths: ["/main", "/light"] },
  software: { name: "Software", route: "/software", paths: ["/software"] },
  notes: { name: "Notes", route: "/notes", paths: ["/notes"] },
  trl: { name: "TRL", route: "/trl", paths: ["/trl"] },
};

export const isLocked = (id) => LOCKED.includes(id);
export const lockName = (id) => PAGES[id]?.name || "";
export const lockRoute = (id) => PAGES[id]?.route || "/";

// The locked page an address belongs to, or null when anybody may go there.
export function lockOf(address) {
  const path = String(address || "").split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  return LOCKED.find((id) => PAGES[id].paths.some((base) => path === base || path.startsWith(`${base}/`))) || null;
}
