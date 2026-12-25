// The games keep their own list, /games/games.json. It is asked for once, by whoever needs it first.
import { useEffect, useState } from "react";

let asked = null, known = [];
export const askGames = () => (asked ||= fetch("/games/games.json").then((answer) => (answer.ok ? answer.json() : [])).then((list) => { known = Array.isArray(list) ? list : []; return known; }).catch(() => { asked = null; return known; }));

export function useGames(on = true) {
  const [games, setGames] = useState(known);
  useEffect(() => {
    if (!on) return undefined;
    let here = true;
    askGames().then((list) => { if (here) setGames(list); });
    return () => { here = false; };
  }, [on]);
  return games;
}
