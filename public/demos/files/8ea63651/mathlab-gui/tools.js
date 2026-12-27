// Everything there is, as it stands on the first screen: [id, name, what it is about, other words for the search].
export const GROUPS = [
  ["Math", [
    ["calculator", "Calculator", "Whole expressions, brackets and a history", "sum plus minus"],
    ["storage", "Digital storage", "From bits to terabytes, in both directions", "converter byte kilobyte megabyte gigabyte units"],
  ]],
  ["Polynomials", [
    ["quadratic", "Quadratic", "Two roots, a parabola and how to get there", "equation solve curve"],
    ["cubic", "Cubic", "Three roots and their curve", "equation solve"],
    ["quartic", "Quartic", "Four roots and their curve", "equation solve"],
  ]],
  ["Time", [
    ["clock", "Clock", "The time, large enough to leave it on the screen", "watch hour"],
    ["timer", "Timer", "Runs out like sand, and rings", "alarm countdown"],
    ["stopwatch", "Stopwatch", "To the hundredth, with laps", "laps measure"],
  ]],
  ["Other", [
    ["notepad", "Notepad", "Notes that save themselves", "text write file"],
    ["students", "Student form", "Entries that become a spreadsheet", "excel table"],
  ]],
  ["About", [
    ["documentation", "Documentation", "What the project was made of", "statistics readme help"],
    ["credits", "Credits", "Shariq, Arub and Ahmed", "people names"],
  ]],
];
export const TOOLS = new Map(GROUPS.flatMap(([group, list]) => list.map(([id, name, about, words]) => [id, { id, name, about, words, group }])));
