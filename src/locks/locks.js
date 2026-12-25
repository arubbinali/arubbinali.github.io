// Whether the locked pages are open in this visit, and which of them somebody is asking for right
// now. One password opens all of them, until the last tab of the site is closed.
import { useSyncExternalStore } from "react";
import { lockOf } from "../data/locks.mjs";
import { fits, keyOf } from "./key.mjs";

const KEPT = "doaor-key";
const stored = () => { try { return window.sessionStorage.getItem(KEPT); } catch { return null; } };
const keep = (value) => { try { if (value) window.sessionStorage.setItem(KEPT, value); else window.sessionStorage.removeItem(KEPT); } catch { /* Then it is only known until the page is left. */ } };

let key = typeof window !== "undefined" && fits(stored()) ? stored() : null;
const SHUT = { open: false, asked: null };
let state = { open: Boolean(key), asked: null };
const listeners = new Set();
const set = (next) => { state = { ...state, ...next }; listeners.forEach((fn) => fn()); };
const listen = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export const isOpen = () => state.open;
export const useLocks = () => useSyncExternalStore(listen, () => state, () => SHUT);

// The other tabs of this visit know the key already, and hear of it when one of them opens or locks.
const tabs = typeof window !== "undefined" && "BroadcastChannel" in window ? new window.BroadcastChannel(KEPT) : null;
const take = (value) => { key = value; keep(value); set({ open: Boolean(value) }); };
if (tabs) {
  tabs.onmessage = ({ data }) => {
    if (data?.wanted && key) tabs.postMessage({ key });
    else if (data?.locked && key) take(null);
    else if (!key && fits(data?.key)) take(data.key);
  };
  if (!key) tabs.postMessage({ wanted: true });
}

// The key a word turns into if it is the password, else null. It opens nothing yet, so that there
// is time to show how the lock gives way.
export function tryWord(word) { const made = keyOf(word); return fits(made) ? made : null; }
export function openWith(made) { if (!fits(made)) return; take(made); tabs?.postMessage({ key: made }); }
export function lockAgain() { take(null); tabs?.postMessage({ locked: true }); }

// Someone wants to go to a locked page. `from` is where on the screen they pressed.
export const askFor = (route, from = null) => set({ asked: { route, id: lockOf(route), from } });
export const stopAsking = () => { if (state.asked) set({ asked: null }); };
