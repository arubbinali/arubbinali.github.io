import React from "react";
import useFit from "./useFit";

// The window of dank_app.py. scripts/make-dank-demo.mjs takes it out of the Python file.
export default function DankApp() {
  const box = useFit(1440);
  return <div className="stage-window" ref={box}><iframe src="/demos/dank/index.html" title="The window of dank_app.py, with a pretend bot" /></div>;
}
