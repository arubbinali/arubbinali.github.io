import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FiPlay } from "react-icons/fi";
import { PageFoot, PageHead, PageTree, Pill } from "../components/Page";
import Viewer from "../components/Viewer";
import { REPOS } from "../data/repos.mjs";
import { PROJECT_ENTRIES } from "../data/works.mjs";
import ProjectDemo, { DesktopDownload } from "../demos/ProjectDemo";
import aboutApp from "../assets/works/video-gui_main.webp";
import codeApp from "../assets/works/video-gui_code.webp";
import dml from "../assets/works/video-dmlexecutor.webp";
import dql from "../assets/works/video-dqlexecutor.webp";
import inheritance from "../assets/works/video-inheritance.webp";
import mathlab from "../assets/works/video-mathlabgui.webp";
import tables from "../assets/works/video-tabledescription.webp";
import DustText from "../components/DustText";

const legacy = (path) => `/old/${path}`;
const SCHOOL = legacy("for%20site/move/main.html");
// How long each one took, by its name in the address.
const TIME = Object.fromEntries(PROJECT_ENTRIES.map((entry) => [entry.id.split("#")[1], entry.time.replace(" · ", " over ")]));
const A = ({ to, children }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>;
const PYTHON = <A to="https://www.python.org/">Python</A>, TKINTER = <A to="https://docs.python.org/3/library/tkinter.html">Tkinter</A>, CUSTOM = <A to="https://customtkinter.tomschimansky.com/">CustomTkinter</A>;
const AHMAD = <A to="https://github.com/Badareharm/">Ahmad</A>, SHARIQ = <A to="https://github.com/shariqnauman/">Shariq</A>;

const PROJECTS = [
  {
    id: "school", title: "My School's Revamped Website", line: "Website, approved 16 November 2024",
    stage: <SchoolSite />,
    text: <><p>I officially presented my <A to="https://pisjes.edu.sa/">school</A>'s enhanced variant of its existing website to the school's <A to="https://www.linkedin.com/in/adnannasir/">principal and web developer</A>. The project was approved on 16 November 2024.</p>
      <p>The complete main page is right here, so it can be explored directly and compared with the school's website as it appeared on that date.</p></>,
    facts: [["Made with", "HTML, CSS, JavaScript"], ["Time", TIME.school], ["Source", "3,270 lines"]],
    lists: [["What is new", ["Dark mode", "Interactive navigation, buttons, and footer", "Modern widget shadows and visual system", "Smoother transitions and fluid animations", "Color variants and enhanced typography"]]],
    links: <><Pill href={SCHOOL}>See the website</Pill><Pill href="https://web.archive.org/web/20241116012342/https://pisjes.edu.sa/">The original on that day</Pill><Pill href="/works/docs.html#school-docs">Docs</Pill></>,
  },
  {
    id: "inheritance", title: "Islamic Inheritance Calculator", line: "Python, November 2021, Grade 9",
    stage: <ProjectDemo id="inheritance" clip="Preview of the inheritance calculator running in a terminal" />,
    text: <><p>A terminal-based graphical inheritance calculator developed solely in {PYTHON}, designed to model inheritance distribution according to <A to="https://islamqa.info/en/answers/225165/rules-of-inheritance-in-islam">Islamic jurisprudence laws</A>.</p>
      <p>I presented it as my first project at my school's annual science and art exhibition in November 2021, where it placed second.</p></>,
    facts: [["Made with", "Python"], ["Result", "Second place at the school's exhibition"], ["Time", TIME.inheritance], ["Source", "2,222 lines"]],
    lists: [
      ["What it asks for", ["13 inputs on relationship count: spouse, children, grandchildren, siblings and more", "Wealth", "Zakat", "Mehr", "Loan", "Will"]],
      ["How it shows the shares", ["Text", "Percentages and fractions of each heir's share", "Tree structure", "Table structure", "Array format", "Pie chart"]],
      ["What is in it", ["Complex validations and exceptions", "Multiple libraries for a graphical, user-friendly terminal interface", "Loading bars, colors, and emojis", "Accurately implemented Islamic inheritance laws"]],
    ],
    videos: [["Inheritance Calculator", "1:22", "inheritance", inheritance]],
    links: <><DesktopDownload file="Inheritance-Calculator.exe" /><Pill href={REPOS.inheritance.url}>GitHub source</Pill><Pill href="/works/docs.html#inheritance-docs">Docs</Pill></>,
  },
  {
    id: "mathlab", title: "Mathematical & Utility GUI", line: "Python and Tkinter, November 2023, Grade 11",
    stage: <ProjectDemo id="mathlab" clip="Preview of the MathLab GUI calculators and tools" />,
    text: <><p>A prototype GUI application developed in {PYTHON} with {TKINTER} and {CUSTOM}, featuring mathematical calculators, time, utility, and miscellaneous modules.</p>
      <p>I presented it with {SHARIQ} and {AHMAD} at my school's annual science and art exhibition in November 2023. It was my first GUI software project and placed second.</p></>,
    facts: [["Made with", "Python, Tkinter, CustomTkinter"], ["Team", <>{SHARIQ}, {AHMAD} and me</>], ["Result", "Second place at the school's exhibition"], ["Time", TIME.mathlab], ["Source", "2,334 lines"], ["Inside", "18 pages, 67 buttons, 117 functions, 141 validations"]],
    videos: [["MathLab GUI", "2:23", "mathlabgui", mathlab], ["About the application", "0:32", "gui_main", aboutApp], ["The code", "1:03", "gui_code", codeApp]],
    links: <><DesktopDownload file="MathLab-GUI.exe" /><Pill href={REPOS.mathlab.url}>GitHub source</Pill><Pill href="/works/docs.html#gui-docs">Docs</Pill></>,
  },
  {
    id: "mysql", title: "MySQL Query Executor & Visualizer", line: "Python, CustomTkinter and SQL, September 2024",
    stage: <ProjectDemo id="mysql" clip="Preview of the MySQL query executor showing query results" />,
    text: <><p>A graphical MySQL query executor developed in {PYTHON}, {TKINTER}, {CUSTOM}, and <A to="https://www.mysql.com/">SQL</A>. It includes Data Manipulation and Data Query Language executors, query history, and a table-schema viewer.</p>
      <p>This was a private group project completed with {AHMAD} in September 2024.</p></>,
    facts: [["Made with", "Python, CustomTkinter, SQL"], ["Team", <>{AHMAD} and me</>], ["Time", TIME.mysql], ["Source", "731 lines in four files"]],
    videos: [["DML executor", "0:40", "dmlexecutor", dml], ["DQL executor", "1:24", "dqlexecutor", dql], ["Table description", "0:44", "tabledescription", tables]],
    links: <><DesktopDownload file="MySQL-Query-Visualizer.exe" /><Pill href={REPOS.mysql.url}>GitHub source</Pill><Pill href="/works/docs.html#mysql-docs">Docs</Pill></>,
  },
];

const TREE = PROJECT_ENTRIES.map((entry) => ({ id: entry.id.split("#")[1], name: entry.short }));

// The site itself, scrolling and all, as large as the laptop it was made on and scaled to fit
// here. It only takes the wheel once it has been asked to, so that nobody gets stuck in it on the
// way down the page.
const LAPTOP = 1280;
function SchoolSite() {
  const [live, setLive] = useState(false), frame = useRef(null);
  useLayoutEffect(() => {
    const stage = frame.current, fit = () => stage.style.setProperty("--fit", Math.min(1, stage.clientWidth / LAPTOP).toFixed(4));
    fit();
    if (!("ResizeObserver" in window)) return undefined;
    const watch = new ResizeObserver(fit);
    watch.observe(stage);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!live) return undefined;
    const out = (event) => { if (!frame.current?.contains(event.target)) setLive(false); };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, [live]);
  return <div className="stage is-site" ref={frame} data-live={live || undefined}>
    <iframe className="as-taken" src={SCHOOL} title="The school's website, as I made it" loading="lazy" tabIndex={live ? 0 : -1} />
    {!live && <div className="stage-start"><button type="button" className="pill" onClick={() => setLive(true)}><FiPlay aria-hidden="true" />Explore it here</button><span>The whole page, with everything working.</span></div>}
  </div>;
}

function Videos({ list, onWatch }) {
  return <div className="recordings" data-rise="">
    <h3>Recordings of the original</h3>
    <ul>{list.map(([title, long, name, picture]) => <li key={name}><button type="button" onClick={() => onWatch({ title, name })}>
      <span className="recording-picture"><img className="as-taken" src={picture} alt="" width="800" height="450" loading="lazy" /><i aria-hidden="true"><FiPlay /></i></span>
      <span className="recording-name">{title}<small>{long}</small></span>
    </button></li>)}</ul>
  </div>;
}

export default function Projects() {
  const [video, setVideo] = useState(null);
  return <>
    <PageHead way={[["My works", "/works/"]]} title="Projects">My original projects, with their history, their demos and their documentation. Most of them run right here in the page.</PageHead>
    <div className="page-body">
      <PageTree name="Projects" items={TREE} />
      <div className="page-parts">
        {PROJECTS.map((project) => <article className="part" id={project.id} key={project.id}>
          <header><DustText>{project.title}</DustText><p data-rise="">{project.line}</p></header>
          <div data-rise="">{project.stage}</div>
          <div className="part-text" data-rise=""><div className="prose">{project.text}</div>
            <dl className="facts">{project.facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl></div>
          {project.lists && <div className="part-lists" data-rise="" data-many={project.lists.length}>{project.lists.map(([title, points]) => <section key={title}><h3>{title}</h3><ul>{points.map((point) => <li key={point}>{point}</li>)}</ul></section>)}</div>}
          {project.videos && <Videos list={project.videos} onWatch={setVideo} />}
          <div className="pills" data-rise="">{project.links}</div>
        </article>)}
        <article className="part" id="bonus">
          <header><DustText>Bonus projects</DustText><p data-rise="">2017 to today</p></header>
          <div className="part-pair">
            <section data-rise=""><h3>My mini JavaScript projects on Khan Academy</h3>
              <p>I began learning <A to="https://www.javascript.com/">JavaScript</A> (<A to="https://github.com/processing-js/processing-js">ProcessingJS</A>) on <A to="https://www.khanacademy.org/">Khan Academy</A> in 2017 and developed several mini-projects along the way. This is the final compilation, linking all my work from 2017 to 2020 into one central project.</p>
              <Pill href="https://www.khanacademy.org/computer-programming/a-compilation-of-my-mini-js-programs-2017-2020/6623482539327488">Open the compilation</Pill></section>
            <section data-rise="" style={{ "--i": 1 }}><h3>This website</h3>
              <p>A compilation showcasing all my professional solo projects, group projects, certifications and docs, from 2017 to the present day.</p>
              <div className="pills"><Pill href={REPOS.portfolio.url}>GitHub source</Pill><Pill href="/works/about.html">About it</Pill></div></section>
          </div>
        </article>
      </div>
    </div>
    <PageFoot />
    {video && <Viewer label={video.title} onClose={() => setVideo(null)}><video className="as-taken" controls autoPlay playsInline src={legacy(`vid/${video.name}.mp4`)} /></Viewer>}
  </>;
}
