// The window here is the real one from dank_app.py. What stands behind it is pretend: no Discord,
// no accounts and no network. It prints what dank_bot.py prints and makes up what the game would
// answer, so that everything in the window can be tried.
(() => {
  const PRESETS = [["Postmeme", "/postmemes"], ["Trivia", "/trivia"], ["Open", "open selected accounts at the Dank Memer chat"], ["Pause", "pause/resume a running account"], ["New", "open login browser, create an account"], ["Edit", "edit an account's Dank Memer chat URL"], ["Exit", "stop everything and close"]];
  const ITEMS = [["Bank Note", 48000], ["Plastic Box", 9500], ["Normie Box", 21000], ["Padlock", 6200], ["Lucky Horseshoe", 31000], ["Joke Book", 14500]];
  const LINES = ["Your meme is trending on TikTok!", "Your meme did pretty well.", "People liked your meme, sort of.", "Nobody laughed, but a bot did."];
  const chance = (part) => Math.random() < part, between = (a, b) => a + Math.random() * (b - a), one = (list) => list[Math.floor(Math.random() * list.length)];
  const clock = (at = Date.now()) => new Date(at).toTimeString().slice(0, 8), stamp = () => `[${clock()}]`;

  // --- the accounts, and what they have earned so far ---
  const accounts = {};
  function begin(name, preset, minutes = 0) {
    const worth = Math.round(between(7e6, 9e6)), at = Date.now() - minutes * 6e4;
    const one = accounts[name] = { name, preset, paused: false, idle: false, at, seconds: 0, cash: 0, start: worth, worth, change: 0, checked: at, sent: {}, history: [], action: "Starting up...", lines: [], marked: -10 };
    one.sent[preset === "Trivia" ? "/trivia" : "/postmemes"] = 0;
    if (preset === "Postmeme") Object.assign(one.sent, { "pls use 157": 1, "pls use 248": 1 });
    for (let s = 0; s < minutes * 60; s += 2.6) play(one, 2.6, at + s * 1000);
    return one;
  }
  function play(one, seconds, now = Date.now()) {
    if (one.idle || one.paused) return;
    one.seconds += seconds;
    const command = one.preset === "Trivia" ? "/trivia" : "/postmemes";
    one.sent[command] += 1;
    if (one.preset === "Postmeme") { one.sent["pls use 157"] = 1 + Math.floor(one.seconds / 961); one.sent["pls use 248"] = 1 + Math.floor(one.seconds / 1201); }
    const coins = chance(.78) ? Math.round(between(900, one.preset === "Trivia" ? 4200 : 9800)) : 0;
    one.cash += coins;
    one.action = chance(.5) ? `Sent '${command}' at ${clock(now)}` : `Clicked ${one.preset === "Trivia" ? "trivia 'B'" : "postmemes 'TikTok'"} at ${clock(now)}`;
    const said = [one.preset === "Trivia" ? (coins ? "You got the answer correct!" : "No, the correct answer was C.") : one_(LINES), coins ? `You Received: ⏣ ${coins.toLocaleString("en")}` : "You Received: nothing this time"];
    if (one.preset !== "Trivia" && chance(.055)) { const [name, price] = one_(ITEMS); one.found = (one.found || 0) + price; said.push(`• 1 ${name}`); }
    one.lines = [...one.lines, ...said].slice(-6);
    if (one.preset !== "Trivia" && now - one.checked >= 12e4) { one.change = one.found || 0; one.worth += one.change; one.found = 0; one.checked = now; one.action = `Inventory now ${one.worth.toLocaleString("en")} (+${one.change.toLocaleString("en")}) at ${clock(now)}`; }
    if (one.seconds - one.marked >= 10) { one.marked = one.seconds; const items = one.worth - one.start; one.history.push({ min: +(one.seconds / 60).toFixed(2), cash: one.cash, items, net: one.cash + items }); }
  }
  const one_ = one;

  // What /stats answers: the same shape as build_web_state() and build_combined_state().
  function stateOf(a) {
    const items = a.worth - a.start, hours = Math.max(a.seconds, 1) / 3600, cash = a.cash / hours, all = (a.cash + items) / hours;
    return {
      status: "ok", account: a.name, uptime_seconds: Math.floor(a.seconds), last_action: a.idle ? "idle — not running" : a.paused ? "paused" : a.action,
      totals: { commands_sent: Object.values(a.sent).reduce((x, y) => x + y, 0), coins_earned: a.cash, item_value_gained: items, total_earned: a.cash + items },
      inventory: { starting: a.start, current: a.worth, last_change: a.change, next_check_in: Math.max(0, 120 - Math.floor((Date.now() - a.checked) / 1000)) },
      rates: { cash_per_hr: cash, cash_per_24h: cash * 24, total_per_min: all / 60, total_per_hr: all, total_per_24h: all * 24 },
      history: a.history, commands: Object.entries(a.sent).map(([command, sent_count]) => ({ command, sent_count })), items_collected: {}, recent_lines: a.lines,
    };
  }
  function stats() {
    const list = Object.values(accounts).map(stateOf), sum = (part, key) => list.reduce((all, a) => all + (a[part][key] || 0), 0);
    const add = (part) => Object.fromEntries(Object.keys(list[0][part]).map((key) => [key, sum(part, key)]));
    const minutes = [...new Set(list.flatMap((a) => a.history.map((p) => p.min)))].sort((a, b) => a - b), at = list.map(() => 0), last = list.map(() => ({ cash: 0, items: 0 }));
    const history = minutes.map((min) => {
      list.forEach((a, i) => { while (at[i] < a.history.length && a.history[at[i]].min <= min) last[i] = a.history[at[i]++]; });
      const cash = last.reduce((all, p) => all + p.cash, 0), items = last.reduce((all, p) => all + p.items, 0);
      return { min, cash, items, net: cash + items };
    });
    return { status: "ok", uptime_seconds: Math.max(...list.map((a) => a.uptime_seconds)), last_action: "", totals: add("totals"), inventory: add("inventory"), rates: add("rates"), history, commands: list[0].commands, items_collected: {}, recent_lines: [], accounts: list };
  }

  // --- the launcher: what it prints and what it asks ---
  const out = [], say = (text = "") => String(text).split("\n").forEach((line) => out.push(["line", line])), ask = (text) => out.push(["partial", text]);
  const names = () => Object.keys(accounts), running = () => Object.values(accounts).filter((a) => !a.idle);
  let answer = () => {};
  function menu() {
    if (running().length) { say("\nCurrently running:"); running().forEach((a) => say(a.paused ? `  ${a.name} is paused (${a.preset})` : `  ${a.name} — ${a.preset}`)); }
    say("\nAvailable presets:");
    PRESETS.forEach(([name, line], i) => say(`  ${i + 1}. ${name}  (${line})`));
    ask(`Select preset [1-${PRESETS.length}]: `);
    answer = (text) => {
      const preset = PRESETS[Number(text) - 1]?.[0];
      if (!preset) { say("Invalid choice, try again."); ask(`Select preset [1-${PRESETS.length}]: `); return; }
      ({ Postmeme: () => which(run(preset)), Trivia: () => which(run(preset)), Open: () => which(open), Pause: pause, New: create, Edit: () => which(edit), Exit: stop })[preset]();
    };
  }
  function pick(text, from) {
    if (/^(all)?$/i.test(text)) return from;
    return [...new Set(text.toLowerCase().split(/[,\s]+/).flatMap((part) => {
      const [, a, b] = /^(\d+)-(\d+)$/.exec(part) || [];
      return a ? from.slice(Math.min(a, b) - 1, Math.max(a, b)) : [from[part - 1] || from.find((name) => name === part)];
    }).filter(Boolean))];
  }
  function which(then) {
    say("\nAccounts:"); names().forEach((name, i) => say(`  ${i + 1}. ${name}`));
    ask("Run on which accounts? (e.g. '2,3,5', '1-3', 'all', or Enter for all): ");
    answer = (text) => { const chosen = pick(text, names()); if (!chosen.length) say("No accounts selected — back to preset selection."); else then(chosen); if (chosen.length ? then !== edit : true) menu(); };
  }
  const run = (preset) => (chosen) => {
    chosen.forEach((name) => { const old = accounts[name]; if (!old.idle) say(`${stamp()} Restarted ${name}: ${old.preset} -> ${preset}`); begin(name, preset); });
    say(`${stamp()} Started ${chosen.length} account(s) with '${preset}' preset.`);
  };
  const open = (chosen) => { chosen.forEach((name) => say(`${stamp()} Opened ${name} (port ${9222 + 111 * names().indexOf(name)})`)); say(`${stamp()} Opened ${chosen.length} account(s). Pick another preset.`); };
  function pause() {
    const list = running().map((a) => a.name);
    if (!list.length) { say("Nothing is running — start an account first."); menu(); return; }
    say("\nRunning accounts:"); list.forEach((name, i) => say(`  ${i + 1}. ${name} — ${accounts[name].preset} (${accounts[name].paused ? "PAUSED" : "running"})`));
    ask("Pause/resume which accounts? (e.g. '1,2', names, or Enter to cancel): ");
    answer = (text) => { pick(text, list).forEach((name) => { const a = accounts[name]; a.paused = !a.paused; say(a.paused ? `${name} is paused. Pick Pause again to go on.` : `${name} — ${a.preset}`); }); menu(); };
  }
  function create() {
    say("\n--- Creating a new account ---"); ask("Account name (or blank to cancel): ");
    answer = (text) => {
      if (!/^[\w-]{1,30}$/.test(text)) { say("Name can only contain letters, digits, _ and - (max 30 chars). Try again."); ask("Account name (or blank to cancel): "); return; }
      if (accounts[text] || names().length > 5) { say(accounts[text] ? "That name already exists. Pick another." : "Six accounts are enough for a pretend bot."); menu(); return; }
      begin(text, "Postmeme"); accounts[text].idle = true;
      say(`${stamp()} Here nobody has to log in: '${text}' is a pretend account.`); say(`${stamp()} Saved '${text}' (#${names().length} created). Pick another preset.`); menu();
    };
  }
  function edit([name]) {
    say(`\nEditing '${name}' — current URL: (pretend)`); ask("New Dank Memer chat URL (blank to keep current): ");
    answer = () => { say(`Kept existing URL for '${name}'.`); menu(); };
  }
  function stop() { running().forEach((a) => { a.idle = true; a.paused = false; }); say("\nSession terminated by keyboard interrupt."); say(`${stamp()} Everything has stopped. Start an account to go on.`); menu(); }

  begin("main", "Postmeme", 47); begin("second", "Trivia", 31);
  say(`${stamp()} Dashboard: http://127.0.0.1:8765`); menu();
  window.setInterval(() => running().forEach((a) => play(a, 2.6)), 2600);
  window.pretend = { stats };
  window.pywebview = { api: { send_input: async (text) => { answer(String(text).trim()); return ""; }, pull_output: async () => out.splice(0) } };
})();
