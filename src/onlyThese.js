// Puts everything on the page but these out of reach, for the pointer, the keyboard and screen
// readers alike. Call what comes back to let go of it again.
export function onlyThese(...kept) {
  const nodes = kept.filter(Boolean), off = [];
  const visit = (parent) => {
    for (const child of parent.children) {
      if (nodes.includes(child) || child.tagName === "SCRIPT" || child.tagName === "STYLE") continue;
      if (nodes.some((node) => child.contains(node))) visit(child);
      else if (!child.inert) { child.inert = true; off.push(child); }
    }
  };
  visit(document.body);
  return () => off.forEach((node) => { node.inert = false; });
}
