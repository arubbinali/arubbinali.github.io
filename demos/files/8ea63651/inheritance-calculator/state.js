// What is entered, what follows from it, and who is being looked at.
import { call } from "../shared/js/bridge.js";
import { value } from "../shared/js/dom.js";

// Around the star, clockwise, beginning on the left.
export const ORDER = ["husband", "wives", "paternal_grandfather", "father", "paternal_grandmother", "maternal_grandmother", "mother", "brothers", "sisters", "daughters", "granddaughters", "grandsons", "sons"];
export const NAMES = {
  husband: ["Husband", "Husband"], wives: ["Wife", "Wives"], father: ["Father", "Father"], mother: ["Mother", "Mother"], daughters: ["Daughter", "Daughters"], sons: ["Son", "Sons"],
  brothers: ["Brother", "Brothers"], sisters: ["Sister", "Sisters"], paternal_grandfather: ["Paternal grandfather", "Paternal grandfather"], paternal_grandmother: ["Paternal grandmother", "Paternal grandmother"],
  maternal_grandmother: ["Maternal grandmother", "Maternal grandmother"], grandsons: ["Grandson", "Grandsons"], granddaughters: ["Granddaughter", "Granddaughters"],
};
export const MOST = { husband: 1, wives: 4, father: 1, mother: 1, paternal_grandfather: 1, paternal_grandmother: 1, maternal_grandmother: 1 };
export const LARGEST = 999; // the original sets no limit for the others; more than this has no room here
export const most = (who) => MOST[who] ?? LARGEST;

export const family = value({});
export const amounts = value({ wealth: "", zakat: "", mehr: "", loan: "", will: "" });
export const result = value(null);
export const chosen = value(null);  // whose explanation is open
export const pointed = value(null); // whom the pointer or the keyboard is at
export const taken = value(null);   // which of the amounts, to show it in the picture
export const looked = () => pointed.now || chosen.now;

let asked = 0;
async function work() {
  const mine = ++asked;
  try {
    const next = await call("divide", { family: family.now, amounts: amounts.now });
    if (mine === asked) result.set(next);
  } catch (problem) { console.error(problem); }
}
family.on(work); amounts.on(work);
work();

export const count = (who) => family.now[who] || 0;
// Why somebody cannot be added, or nothing.
export function barred(who) {
  if (who === "husband" && count("wives")) return "A wife is there, so there cannot be a husband too.";
  if (who === "wives" && count("husband")) return "The husband is there, so there cannot be a wife too.";
  if (count(who) >= most(who)) return who === "wives" ? "Not more than four wives." : `There can only be one ${NAMES[who][0].toLowerCase()}.`;
  return "";
}
export function set(who, number) {
  number = Math.max(0, Math.min(most(who), Math.round(number) || 0));
  if (number && !count(who) && barred(who)) return false;
  if (number === count(who)) return false;
  const next = { ...family.now };
  if (number) next[who] = number; else { delete next[who]; if (chosen.now === who) chosen.set(null); }
  family.set(next);
  return true;
}
