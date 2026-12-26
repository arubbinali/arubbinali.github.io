// The rules of lottery_sim_webapp.py and fight_sim_webapp.py, line by line, so that what runs in
// the page answers like the Python originals.
const TICKET = 10_000, AFTER_TAX = 0.75;

// Your share of the tickets is your chance, and the winner takes three quarters of the pot.
export function lottery({ cash, stake, least, most, rounds }, random = Math.random) {
  const tickets = Math.floor(stake / TICKET), played = [];
  let now = cash, wins = 0;
  for (let i = 0; i < rounds; i += 1) {
    const pot = least + random() * (most - least), chance = tickets / (pot / TICKET), won = random() < chance;
    const change = Math.round((won ? pot * AFTER_TAX : 0) - stake);
    now += change; wins += won;
    played.push({ bet: stake, chance, won, change, now });
  }
  return { played, wins, top: played.reduce((most, one) => Math.max(most, one.now), cash) };
}

// A part of your cash each round: less after three wins, more after five losses, never above 20 %.
export function fight({ cash, percent, rounds }, random = Math.random) {
  const played = [];
  let now = cash, wins = 0, inRow = 0; // above zero: won so often in a row, below: lost
  for (let i = 0; i < rounds; i += 1) {
    const bet = Math.max(1, Math.min(now * (percent / 100) * (inRow >= 3 ? 0.7 : inRow <= -5 ? 1.8 : 1), now * 0.2));
    const chance = Math.min(0.9, Math.max(0.1, 0.5 - 0.03 * Math.max(0, inRow) + 0.04 * Math.max(0, -inRow))), won = random() < chance;
    const change = won ? bet : -bet;
    now += change; wins += won; inRow = won ? Math.max(0, inRow) + 1 : Math.min(0, inRow) - 1;
    played.push({ bet, chance, won, change, now });
  }
  return { played, wins, top: played.reduce((most, one) => Math.max(most, one.now), cash) };
}

// The same again and again: how many of the runs ended in profit, and what was left after the one in the middle.
export function often(play, options, times = 1000, random = Math.random) {
  const ends = Array.from({ length: times }, () => play(options, random).played.at(-1).now).sort((a, b) => a - b);
  return { profit: ends.filter((end) => end > options.cash).length / times, middle: ends[times >> 1] };
}

// Dank Memer writes 1,500,000 as 1.5M, and so may you.
const UNITS = [["T", 1e12], ["B", 1e9], ["M", 1e6], ["k", 1e3]];
export function amount(text) {
  const found = /^(\d+(?:\.\d*)?|\.\d+)\s*([kmbt]?)$/i.exec(String(text).replace(/[,\s_]/g, ""));
  return found ? Number(found[1]) * (UNITS.find(([unit]) => unit.toLowerCase() === found[2].toLowerCase())?.[1] || 1) : NaN;
}
export function brief(value) {
  const size = Math.abs(value), [unit, by] = UNITS.find(([, least]) => size >= least * 0.9995) || ["", 1];
  return `${value < 0 ? "−" : ""}${(size / by).toLocaleString("en", { maximumSignificantDigits: 3 })}${unit}`;
}
