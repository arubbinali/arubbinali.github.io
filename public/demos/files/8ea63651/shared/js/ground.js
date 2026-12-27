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
}
