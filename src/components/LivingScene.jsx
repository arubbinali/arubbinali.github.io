import React, { useEffect, useRef } from "react";

// The canvas behind the main page. The page is there first, the scene is fetched after it.
export default function LivingScene({ stage, paused }) {
  const host = useRef(null);
  useEffect(() => stage.mount(host.current), [stage]);
  useEffect(() => { stage.paused = paused; }, [stage, paused]);
  return <div ref={host} className="living-scene" aria-hidden="true" />;
}
