import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import PrimaryShell from "../components/PrimaryShell";
import "./comingSoon.css";

export default function ComingSoon({ title }) {
  useEffect(() => { document.title = `${title} is coming soon | doaor`; }, [title]);
  return <main className="App primary-shell-host coming-soon-page">
    <PrimaryShell current={title} />
    <div className="coming-soon-copy">
      <h1>{title}</h1>
      <p>Coming soon.</p>
      <nav aria-label="Pages that are open"><Link to="/works/projects.html">View my works</Link><Link to="/">Home</Link></nav>
    </div>
  </main>;
}
