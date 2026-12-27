// The app's single Lenis instance, shared so in-page links glide the same way
// the wheel does instead of jumping.
let lenis = null;
const holders = new Set(); // what keeps the page still at the moment: a menu, the terminal, …
let waiting = null; // the place to go to as soon as nothing does any more
export const setSmoothScroll = (instance) => { lenis = instance; if (holders.size) lenis?.stop(); };

const HEADER = 100;
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

// To a place on the page, in so many seconds.
export function glideTo(top, seconds, easing = easeInOut) {
  if (lenis && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) lenis.scrollTo(top, { duration: seconds, easing, force: true });
  else window.scrollTo(0, top);
}

// At once, and without the wheel carrying on from before.
export function jumpTo(top) {
  if (lenis) lenis.scrollTo(top, { immediate: true, force: true });
  window.scrollTo(0, top);
}

// It moves again once nobody holds it any more. `who` is any name or object.
export function holdScroll(on, who = "page") {
  if (on) holders.add(who); else holders.delete(who);
  if (holders.size) { lenis?.stop(); return; }
  lenis?.start();
  if (waiting) scrollToSection(waiting);
}

export function scrollToSection(id) {
  waiting = null;
  const named = document.getElementById(id);
  if (!named) return;
  // One of several versions may be out of sight: it comes out first, and the way leads to its heading.
  named.dispatchEvent(new CustomEvent("reveal", { bubbles: true }));
  if (holders.size) { waiting = id; return; } // what the link was in is still closing
  const target = document.getElementById(named.dataset.lands) || named;
  // Sections with their own scroll margin already clear the fixed header.
  const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  const offset = margin ? 0 : -HEADER;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.scrollTo(0, target.getBoundingClientRect().top + window.scrollY - (margin || HEADER));
    return;
  }
  if (lenis) {
    lenis.resize(); // the page may have come up just now, and it is not as long as the one before
    lenis.scrollTo(target, { offset, duration: 1.2, easing: easeInOut });
  }
  else target.scrollIntoView({ behavior: "smooth", block: "start" });
}

// For <a href="#id">: glides there and keeps the address shareable.
export function onSectionLink(event) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
  const id = decodeURIComponent(event.currentTarget.hash.slice(1));
  if (!document.getElementById(id)) return;
  event.preventDefault();
  window.history.replaceState(window.history.state, "", `#${id}`);
  scrollToSection(id);
}
