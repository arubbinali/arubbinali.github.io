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
let leaving = null;
const memory = {
  put(messages) { try { if (messages.length) localStorage.setItem(`${home}-left`, JSON.stringify(messages)); else localStorage.removeItem(`${home}-left`); } catch { /* closed or full */ } },
  take() { try { const kept = JSON.parse(localStorage.getItem(`${home}-left`) || "[]"); this.put([]); return kept; } catch { return []; } },
};

let send, there = Promise.resolve();
if (host) {
  host.addEventListener("message", (event) => hear(event.data));
  send = (message) => host.postMessage(message);
} else if (home) {
  const python = new Worker(new URL("./python.worker.js", import.meta.url));
  let lost = null;
  there = new Promise((done, fail) => {
    const fails = (why) => {
      console.error(why);
      lost = { message: "Python could not be loaded.", original: why };
      for (const id of [...waiting.keys()]) hear({ id, error: lost });
      fail(new Refused(lost));
    };
    python.onmessage = ({ data }) => { if (typeof data === "string") hear(JSON.parse(data)); else if (data.file) give(data.file, data.data); else if (data.ready) done(); else fails(data.failed); };
    python.onerror = (event) => fails(event.message || "The worker did not start");
  });
  there.catch(() => {});
  python.postMessage({ begin: { files: new URL(`../../${home}/python.zip`, import.meta.url).href, name: home, packages: (document.documentElement.dataset.packages || "").split(" ").filter(Boolean) } });
  for (const message of memory.take()) python.postMessage(JSON.stringify(message));
  send = (message) => {
    leaving?.push({ do: message.do, with: message.with });
    if (lost || message.do?.startsWith("shell.")) { if (message.id) hear(lost ? { id: message.id, error: lost } : { id: message.id, ok: null }); } else python.postMessage(JSON.stringify(message));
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
if (!host) addEventListener("pagehide", () => { leaving = home ? [] : null; finish(); if (home) memory.put(leaving); leaving = null; });
if (home && !host) addEventListener("pageshow", (event) => { if (event.persisted) memory.put([]); }); // it was only out of sight

export async function copyText(text) {
  if (host) return call("shell.copy", { text });
  await navigator.clipboard.writeText(text).catch(() => {});
  return true;
}
export const pasteText = () => (host ? call("shell.paste") : navigator.clipboard.readText().catch(() => ""));
