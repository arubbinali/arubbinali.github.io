// Every address but these is the main page. Beside each: which entry of the menu it belongs to.
const PAGES = [["/works", "my works"], ["/about", "about"], ["/stats", "stats"], ["/light", "light"], ["/main", "light"], ["/software", "software"], ["/history"], ["/notes"], ["/trl"]];
export const pageOf = (path) => PAGES.find(([base]) => path === base || path.startsWith(`${base}/`));
export const isInner = (path) => Boolean(pageOf(path));
