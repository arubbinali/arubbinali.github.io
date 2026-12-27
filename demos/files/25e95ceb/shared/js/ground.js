// Runs before anything is drawn. On doaor.com an app is as light or as dark as the site. Inside one
// of its pages it stays dark: the page around it is turned into its own negative as a whole.
{
  const root = document.documentElement, paper = (one) => one.dataset.ground === "paper";
  let light = false, around = null;
  try { light = localStorage.getItem("doaor-light") === "1"; } catch { /* closed */ }
  try { if (window.parent !== window) around = window.parent.document.documentElement; } catch { /* another site */ }
  if (around) { root.dataset.inside = ""; root.dataset.around = paper(around) ? "paper" : "dark"; }
  root.dataset.ground = light && !around ? "paper" : "dark";

  // An app needs the width. A phone that is held upright is asked to turn, while Python loads.
  const upright = matchMedia("(hover: none) and (max-aspect-ratio: 62/100)");
  if (!around && upright.matches) addEventListener("DOMContentLoaded", () => {
    const note = document.createElement("div"), go = document.createElement("button"), words = document.createElement("p");
    note.className = "upright"; words.textContent = "Turn your phone sideways"; go.textContent = "Go on like this"; go.type = "button"; go.className = "pill";
    const off = () => note.remove();
    go.addEventListener("click", off); upright.addEventListener("change", off);
    note.append(words, go); document.body.append(note);
  });

  // On the way here a file can get lost. Then the page starts over by itself, twice at most, and
  // after that it says so. Only its own files count, and not what a host adds to a page.
  const files = new URL("../../", document.currentScript.src).href;
  const vital = (one) => (one.tagName === "SCRIPT" ? one.src : one.rel === "stylesheet" ? one.href : "").startsWith(files);
  const key = `${root.dataset.home}-tries`;
  const tries = () => { try { return Number(sessionStorage.getItem(key)); } catch { return 2; } };
  const put = (count) => { try { sessionStorage.setItem(key, count); } catch { /* closed */ } };
  let lost = false;
  addEventListener("error", ({ target }) => { lost ||= vital(target); }, true);
  addEventListener("load", () => {
    const count = lost ? tries() : 0;
    if (lost && count < 2) { put(count + 1); setTimeout(() => location.reload(), 600 * (count + 1)); return; }
    put(0);
    if (!lost) return;
    const box = document.createElement("div"), words = document.createElement("p"), go = document.createElement("button"), light = paper(root);
    // The styles may be what is missing.
    Object.assign(box.style, { alignContent: "center", background: light ? "#f1f1f1" : "#000", color: light ? "#000" : "#fff", display: "grid", font: "500 17px/1.6 Montserrat, sans-serif", gap: "24px", inset: "0", justifyItems: "center", padding: "24px", position: "fixed", textAlign: "center", zIndex: "400" });
    box.setAttribute("role", "alert"); words.textContent = "The app could not be loaded. Please check the connection."; go.textContent = "Try again"; go.type = "button"; go.className = "pill";
    go.addEventListener("click", () => location.reload());
    box.append(words, go); document.body.append(box); go.focus();
  });
}
