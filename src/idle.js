// For what can wait, such as fetching pages nobody has asked for yet. It runs when the
// browser has nothing better to do, and not while something heavy is being built, like the
// scene of the main page.
let building = Promise.resolve();

export function buildFirst(work) { building = work.catch(() => {}); }

// Returns how to call it off.
export function whenIdle(run, timeout = 2200) {
  const ask = window.requestIdleCallback ? (fn) => window.requestIdleCallback(fn, { timeout }) : (fn) => window.setTimeout(fn, timeout / 2);
  const drop = window.cancelIdleCallback || window.clearTimeout;
  let off = false, handle = ask(() => building.then(() => { if (!off) handle = ask(() => { if (!off) run(); }); }));
  return () => { off = true; drop.call(window, handle); };
}
