import React, { useEffect, useLayoutEffect, useRef } from "react";

// The canvas behind the main page. The page is there first, the scene is fetched after it.
export default function LivingScene({ stage, paused }) {
  const host = useRef(null);
  // It has to stop together with the page: everything that follows the scene is part of it.
  useLayoutEffect(() => stage.mount(host.current), [stage]);
  useEffect(() => { stage.paused = paused; }, [stage, paused]);
  return <div ref={host} className="living-scene" aria-hidden="true" />;
}
