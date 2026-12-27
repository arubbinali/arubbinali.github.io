// Thin lines in a square of 24, drawn for these apps. icon("search")
import { svg } from "./dom.js";

const paths = {
  search: "M10.8 17.3a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm4.7-1.8 4.2 4.2",
  arrow: "M5 12h13.5M13 6.5l5.5 5.5-5.5 5.5",
  back: "M19 12H5.5M11 6.5 5.5 12l5.5 5.5",
  up: "M12 19V5.5M6.5 11 12 5.5l5.5 5.5",
  down: "M12 5v13.5M6.5 13l5.5 5.5 5.5-5.5",
  plus: "M12 5.5v13M5.5 12h13",
  minus: "M5.5 12h13",
  cross: "m6.5 6.5 11 11m0-11-11 11",
  check: "m5.5 12.5 4.2 4.3 8.8-9.3",
  open: "m9 6 6 6-6 6",
  more: "M6 12h.01M12 12h.01M18 12h.01",
  copy: "M9 9h9.5v10.5H9zM15 9V4.5H5.5V15H9",
  save: "M12 4.5v10M7.8 10.6l4.2 4.2 4.2-4.2M5 19.5h14",
  file: "M6.5 3.8h7.2l3.8 3.9v12.5h-11zM13.5 4v4h4",
  folder: "M4 6.5h5.6l1.8 2.2H20v9.8H4z",
  play: "M8 5.5v13l10.5-6.5z",
  pause: "M8.5 6v12M15.5 6v12",
  stop: "M7 7h10v10H7z",
  again: "M19 12a7 7 0 1 1-2.2-5.1M19.2 4v4.2H15",
  table: "M4 5.5h16v13H4zM4 10h16M10 10v8.500",
  links: "M4 5h6v5H4zM14 14h6v5h-6zM7 10v6.500h7",
  server: "M4.500 5h15v5.500h-15zM4.500 13.500h15V19h-15zM8 7.800h.01M8 16.300h.01",
  clock: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-12.500V12l3 2",
  flag: "M6.500 20V4.500h10l-2.200 3.700 2.200 3.800h-10",
  trash: "M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7M10.300 10.500v5.500M13.700 10.500v5.500",
  pen: "m5 19 .9-3.900L16.300 4.700l3 3L8.900 18.100z",
  filter: "M4.500 6h15M7.500 12h9M10.500 18h3",
  expand: "M14.500 4.500h5v5M19 5l-5.500 5.500M9.500 19.500h-5v-5M5 19l5.500-5.500",
  shrink: "M19 10h-5V5M14.500 9.500l5-5M5 14h5v5M9.500 14.500l-5 5",
  bell: "M6.500 16.500V11a5.500 5.500 0 0 1 11 0v5.500l1.500 1.500H5zM10.300 20.300h3.400",
  swap: "M7 4.500v14M3.800 15.500 7 18.700l3.200-3.200M17 19.500v-14M13.800 8.500 17 5.300l3.200 3.200",
  history: "M5 12a7 7 0 1 0 2.300-5.200M4.800 4.500v4h4M12 8.500V12l2.600 1.600",
  info: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-9v5M12 8.200h.01",
  plug: "M9 4v4.500M15 4v4.500M6.500 8.500h11V11a5.500 5.500 0 0 1-11 0zM12 16.500V20",
};

export function icon(name, props) {
  return svg("svg.icon", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.7", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", ...props }, svg("path", { d: paths[name] }));
}
