// The way in: where is the server, and who are you? Or just look around with sample data.
import { Refused, Stopped, call, onSite } from "../shared/js/bridge.js";
import { h } from "../shared/js/dom.js";
import { dustText } from "../shared/js/dust/heading.js";
import { icon } from "../shared/js/icons.js";
import { enter, enterAll, leave } from "../shared/js/motion.js";

export function connection({ before, onOpen, onBack, onSaid }) {
  const title = dustText("h1", "Query Visualizer", { own: true, class: "way-title" });
  const entry = (name, label, given, props) => h("label.entry", { data: { name } }, h("span", null, label), h("input", { type: "text", name, value: given, spellcheck: "false", autocomplete: "off", ...props }));
  const host = entry("host", "Host", before.host, { placeholder: "localhost" }), port = entry("port", "Port", String(before.port), { inputmode: "numeric", placeholder: "3306", class: "figures" }), user = entry("user", "User", before.user, { placeholder: "root" }), password = entry("password", "Password", "", { type: "password" });
  // A website cannot reach a server of MySQL, so there is only the sample data to look around in.
  const fields = onSite ? [] : [host, port, user, password], input = (one) => one.querySelector("input");
  const words = h("span", null, "Connect"), go = h("button.pill", { type: "submit" }, words, icon("arrow"));
  const demo = h(onSite ? "button.pill" : "button.pill.is-soft", { type: "button", onClick: () => open("demo", {}) }, "Explore with demo data", onSite && icon("arrow"));
  const back = h("button.word", { type: "button", onClick: () => onBack() });
  const said = h("div.way-said", { role: "alert" });
  const form = h("form.way-form", { onSubmit: (event) => { event.preventDefault(); open("connect", Object.fromEntries(fields.map((one) => [one.dataset.name, input(one).value]))); } }, ...fields, h("div.pills.way-go", null, onSite ? null : go, demo, back));
  const node = h("div.way", null, h("div.way-head", null, title, h("p", null, "Run SQL and see exactly what it changes, row by row.", onSite && " Here with sample data. The app for Windows also connects to your MySQL server.")), form, said);
  let trying = null;

  async function open(which, given) {
    trying?.abort();
    const mine = trying = new AbortController();
    tell(null);
    if (which === "connect") { words.textContent = "Connecting"; node.dataset.trying = ""; }
    try {
      const about = await call(which, given, { signal: mine.signal });
      if (mine !== trying) return;
      input(password).value = "";
      onOpen(about, which === "connect" ? host : demo);
    } catch (error) {
      if (error instanceof Stopped) return;
      tell(error instanceof Refused ? error : { message: String(error) });
    } finally { if (mine === trying) { trying = null; words.textContent = "Connect"; delete node.dataset.trying; } }
  }
  function tell(problem) {
    for (const one of fields) delete one.dataset.wrong;
    for (const old of said.children) leave(old, { y: -8, long: 180 });
    if (!problem) { onSaid(null); return; }
    const wrong = fields.filter((one) => problem.field?.split(" ").includes(one.dataset.name));
    for (const one of wrong) { one.dataset.wrong = ""; input(one).focus(); input(one).select(); }
    const text = h("div", null, h("strong", null, problem.message), problem.help && h("p", null, problem.help), problem.original && h("p.can-read", null, problem.original));
    said.append(text);
    enter(text, { y: 16 });
    onSaid(text);
  }
  for (const one of fields) input(one).addEventListener("input", () => { delete one.dataset.wrong; });
  node.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (trying) { trying.abort(); trying = null; words.textContent = "Connect"; delete node.dataset.trying; event.preventDefault(); event.stopPropagation(); }
  });
  // With nothing to fill in, Enter goes straight on.
  if (onSite) addEventListener("keydown", (event) => { if (event.key === "Enter" && !event.defaultPrevented && document.activeElement === document.body && node.isConnected && !node.inert && !document.querySelector(".opening, [data-over]")) demo.click(); });
  return {
    node, title, host, demo,
    parts: () => [node.querySelector("p"), ...fields, form.lastChild],
    // There is a connection already, and it can be gone back to.
    still(about) { back.textContent = about ? `Back to ${about.label}` : ""; back.hidden = !about; },
    focus: () => !onSite && input(input(host).value && input(user).value ? password : input(host).value ? user : host).focus({ preventScroll: true }),
    enter: () => enterAll([node.querySelector("p"), ...fields, form.lastChild], { y: 24, step: 60 }),
    tell,
  };
}
