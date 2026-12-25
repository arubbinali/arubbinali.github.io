import React from "react";
import "./lock.css";

// A small padlock beside the name of a locked page. Its bow gives a little when the link it is in is
// pointed at, and stays up once the pages are open.
export default function Lock({ open, label }) {
  return <svg className="lock" data-open={open || undefined} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
    <rect x="4" y="11" width="16" height="10" rx="2.6" /><path className="lock-bow" d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>;
}
