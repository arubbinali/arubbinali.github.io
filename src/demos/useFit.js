import { useLayoutEffect, useRef } from "react";

// For a whole page in a frame: as large as on the laptop it was made on (`wide`), and scaled to fit
// where it stands. The styles of the frame do the rest, with --fit.
export default function useFit(wide) {
  const box = useRef(null);
  useLayoutEffect(() => {
    const node = box.current, fit = () => node.style.setProperty("--fit", Math.min(1, node.clientWidth / wide).toFixed(4));
    fit();
    if (!("ResizeObserver" in window)) return undefined;
    const watch = new ResizeObserver(fit);
    watch.observe(node);
    return () => watch.disconnect();
  }, [wide]);
  return box;
}
