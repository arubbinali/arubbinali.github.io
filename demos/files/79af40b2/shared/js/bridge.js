// The way to the Python side.  await call("tables", { database })
//
// In the app the page talks to its window. While working on the pages and in the tests they are in
// an ordinary browser, and talk to a little server on the same computer instead. On doaor.com there
// is neither of them, and Python runs in the browser too, beside the page.

const host = window.chrome?.webview, home = document.documentElement.dataset.home;
const waiting = new Map(), ears = new Map();
let next = 1;

export class Refused extends Error {
  constructor({ message, ...details }) { super(message); Object.assign(this, details); }
}
export class Stopped extends Error { constructor() { super("Stopped"); this.stopped = true; } }

function hear(message) {
  if (message.event) { for (const ear of ears.get(message.event) || []) ear(message.data); return; }
  const one = waiting.get(message.id);
  if (!one) return;
  waiting.delete(message.id);
  if (message.stopped) one.fail(new Stopped()); else if (message.error) one.fail(new Refused(message.error)); else one.done(message.ok);
}

// Whoever leaves a website does not wait for Python. What still had to be written down then is kept
// in the browser itself, and is the first thing to be done the next time.
let leaving = null, unread = []; // `unread` is from the last time, and Python has not seen it yet
const memory = {
  put(messages) { try { if (messages.length) localStorage.setItem(`${home}-left`, JSON.stringify(messages)); else localStorage.removeItem(`${home}-left`); } catch { /* closed or full */ } },
  take() { try { const kept = JSON.parse(localStorage.getItem(`${home}-left`) || "[]"); this.put([]); return kept; } catch { return []; } },
};

let send, there = Promise.resolve();
if (host) {
  host.addEventListener("message", (event) => hear(event.data));
  send = (message) => host.postMessage(message);
} else if (home) {
  const files = new URL(`../../${home}/python.zip`, import.meta.url).href, packages = (document.documentElement.dataset.packages || "").split(" ").filter(Boolean);
  unread = memory.take();
  let python = null, lost = null, tries = 0, early = unread.map((message) => JSON.stringify(message)); // what is asked for before Python is there
  there = new Promise((done, fail) => {
    const start = () => {
      const one = new Worker(new URL("./python.worker.js", import.meta.url));
      const fails = (why) => {
        if (python !== one) return;
        console.error(why);
        // On the way here a file can get lost. Then it starts over, twice at most.
        if (early && tries < 2) { tries += 1; python = null; one.terminate(); setTimeout(start, 600 * tries); return; }
        lost = { message: "Python could not be loaded.", original: why };
        for (const id of [...waiting.keys()]) hear({ id, error: lost });
        fail(new Refused(lost));
      };
      python = one;
      one.onmessage = ({ data }) => { if (typeof data === "string") hear(JSON.parse(data)); else if (data.file) give(data.file, data.data); else if (data.ready) { early = null; unread = []; done(); } else fails(data.failed); };
      one.onerror = (event) => fails(event.message || "The worker did not start");
      one.postMessage({ begin: { files, name: home, packages } });
      for (const message of early) one.postMessage(message);
    };
    start();
  });
  there.catch(() => {});
  send = (message) => {
    leaving?.push({ do: message.do, with: message.with });
    if (lost || message.do?.startsWith("shell.")) { if (message.id) hear(lost ? { id: message.id, error: lost } : { id: message.id, ok: null }); return; }
    const text = JSON.stringify(message);
    early?.push(text);
    python?.postMessage(text);
  };
} else {
  send = async (message) => {
    try {
      const answer = await fetch("/call", { method: "POST", body: JSON.stringify(message) }).then((one) => one.json());
      if (message.id) hear({ id: message.id, ...answer });
    } catch (error) { if (message.id) hear({ id: message.id, error: { message: String(error) } }); }
  };
  new EventSource("/events").onmessage = (event) => hear(JSON.parse(event.data));
}
export const inWindow = Boolean(host), onSite = Boolean(home) && !host;
export { there }; // Python is there
function give(name, data) {
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([data])), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

export function call(name, given = {}, { signal } = {}) {
  return new Promise((done, fail) => {
    if (signal?.aborted) { fail(new Stopped()); return; }
    const id = next++;
    waiting.set(id, { done, fail });
    signal?.addEventListener("abort", () => { if (waiting.delete(id)) { send({ stop: id }); fail(new Stopped()); } }, { once: true });
    send({ id, do: name, with: given });
  });
}
// Without an answer.
export const tell = (name, given = {}) => send({ do: name, with: given });
export function on(event, ear) {
  if (!ears.has(event)) ears.set(event, new Set());
  ears.get(event).add(ear);
  return () => ears.get(event).delete(ear);
}

// What still has to be written down when the window closes. It waits a moment for that.
const lasts = new Set();
export function atClosing(run) {
  if (!lasts.size && host) tell("shell.waits");
  lasts.add(run);
  return () => lasts.delete(run);
}
const finish = () => Promise.allSettled([...lasts].map((run) => run()));
on("closing", () => finish().then(() => tell("shell.closed")));
if (!host) addEventListener("pagehide", () => { leaving = home ? [...unread] : null; finish(); if (home) memory.put(leaving); leaving = null; });
if (home && !host) addEventListener("pageshow", (event) => { if (event.persisted) memory.put([]); }); // it was only out of sight

export async function copyText(text) {
  if (host) return call("shell.copy", { text });
  await navigator.clipboard.writeText(text).catch(() => {});
  return true;
}
export const pasteText = () => (host ? call("shell.paste") : navigator.clipboard.readText().catch(() => ""));
