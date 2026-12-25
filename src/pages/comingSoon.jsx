import React, { useEffect } from "react";
import { FiLock } from "react-icons/fi";
import { PageHead, Pill } from "../components/Page";
import "./comingSoon.css";

export default function ComingSoon({ title }) {
  useEffect(() => { document.title = `${title} is coming soon | doaor`; }, [title]);
  return <main className="page soon" id="top">
    <PageHead title={title} />
    <div className="page-body soon-body">
      <p><FiLock aria-hidden="true" />Coming soon.</p>
      <nav className="pills" aria-label="Pages that are open"><Pill main href="/works/projects.html">View my works</Pill><Pill href="/">Home</Pill></nav>
    </div>
  </main>;
}
