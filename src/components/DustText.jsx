import React, { useLayoutEffect, useRef } from "react";
import { HeadingOfDust } from "../dust/heading";
import "./dustText.css";

// A heading whose letters are dust, like the word at the top of the terminal: it comes in from all
// sides, stands as letters and makes way for the pointer. `as` says which kind of heading it is.
export default function DustText({ as: Tag = "h2", children, className = "", ...rest }) {
  const node = useRef(null), dust = useRef(null);
  useLayoutEffect(() => {
    const one = dust.current = new HeadingOfDust(node.current);
    return () => { one.end(); dust.current = null; };
  }, []);
  useLayoutEffect(() => { if (dust.current?.word) dust.current.lay(); }); // the words may be others now
  return <Tag {...rest} ref={node} className={`in-dust ${className}`.trim()}>{children}</Tag>;
}
