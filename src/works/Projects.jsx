import React, { useEffect, useState } from "react";
import { FiPlay } from "react-icons/fi";
import { PageFoot, PageHead, PageTree, Pill } from "../components/Page";
import Viewer from "../components/Viewer";
import { whenStill } from "../components/still";
import { REPOS } from "../data/repos.mjs";
import { DOC_GROUPS, PROJECT_ENTRIES } from "../data/works.mjs";
import AppStage, { AppDownload, AppPicture } from "../demos/AppStage";
import DankSim from "../demos/DankSims";
import ProjectDemo, { DesktopDownload } from "../demos/ProjectDemo";
import useFit from "../demos/useFit";
import aboutApp from "../assets/works/video-gui_main.webp";
import codeApp from "../assets/works/video-gui_code.webp";
import dml from "../assets/works/video-dmlexecutor.webp";
import dql from "../assets/works/video-dqlexecutor.webp";
import inheritance from "../assets/works/video-inheritance.webp";
import mathlab from "../assets/works/video-mathlabgui.webp";
import schoolPhone from "../assets/works/school-phone.webp";
import schoolWide from "../assets/works/school-wide.webp";
import tables from "../assets/works/video-tabledescription.webp";
import DustText from "../components/DustText";
import * as PICTURES from "./pictures";
import Versions from "./Versions";

const legacy = (path) => `/old/${path}`;
const SCHOOL = legacy("for%20site/move/main.html");
// How long each one took, by its name in the address: mysql-2024 is one version of a project.
const over = (time) => time?.replace(" · ", " over ");
const TIME = Object.fromEntries(PROJECT_ENTRIES.flatMap((entry) => { const id = entry.id.split("#")[1]; return [[id, over(entry.time)], ...(entry.versions || []).map((one) => [`${id}-${one.id}`, over(one.time)])]; }));
// How much code there is in the newest version, as the docs say it.
const LINES = Object.fromEntries(DOC_GROUPS.filter((group) => group.app).map((group) => { const [files, lines] = group.note.split(" · "); return [group.app, `${lines.replace(" source", "")} in ${files}`]; }));
const A = ({ to, children }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>;
const PYTHON = <A to="https://www.python.org/">Python</A>, TKINTER = <A to="https://docs.python.org/3/library/tkinter.html">Tkinter</A>, CUSTOM = <A to="https://customtkinter.tomschimansky.com/">CustomTkinter</A>;
const AHMAD = <A to="https://github.com/Badareharm/">Ahmad</A>, SHARIQ = <A to="https://github.com/shariqnauman/">Shariq</A>;

const REBUILT = "Rebuilt from the ground up, in Python, JavaScript and WebGL";

// A project with `versions` has the newest one first.
const PROJECTS = [
  {
    id: "mysql", title: "Query Visualizer", versions: [{
    id: "2026", line: REBUILT,
    stage: <AppStage app="query-visualizer" name="Query Visualizer" picture={PICTURES.changes} alt="The Query Visualizer after an update: four rows of a table, with the old and the new value of each side by side" />,
    text: <><p>Runs SQL and shows exactly which rows it changes, with the old and the new value side by side. The databases, the query and its answer are one workspace now.</p>
      <p>It connects to a MySQL server, or opens with sample data, so it can be tried right away.</p></>,
    facts: [["Made with", "Python, SQL, JavaScript, WebGL"], ["Runs on", "Windows, and here in the browser with sample data"], ["Based on", <>The version of September 2024, made with {AHMAD}</>], ["Source", LINES["query-visualizer"]]],
    lists: [["What is new", ["Every changed row before and after, with a slider between the two", "No guessing: if a change cannot be followed, it says so", "Asks first when a query would delete or change everything", "MySQL errors in plain words, with the place in the query marked", "The tables of a database as a picture, with the links between them", "Sorting, searching, copying and CSV, smooth with 100,000 rows"]]],
    pictures: [["The tables, and how they are linked", PICTURES.structure], ["An error in plain words", PICTURES.mistake], ["100,000 rows", PICTURES.rows]],
    links: <><AppDownload repo={REPOS.mysql} size={11} /><Pill href={REPOS.mysql.url}>GitHub source</Pill><Pill href="/works/docs.html#mysql-docs">Docs</Pill></>,
  }, {
    id: "2024", line: "Python, CustomTkinter and SQL",
    stage: <ProjectDemo id="mysql" clip="A film of the Query Visualizer: it runs a query, fixes a typo, opens a table, changes a number and looks up how the table is built" />,
    text: <><p>A graphical MySQL query executor developed in {PYTHON}, {TKINTER}, {CUSTOM}, and <A to="https://www.mysql.com/">SQL</A>. It includes Data Manipulation and Data Query Language executors, query history, and a table-schema viewer.</p>
      <p>This was a private group project completed with {AHMAD} in September 2024.</p></>,
    facts: [["Made with", "Python, CustomTkinter, SQL"], ["Team", <>{AHMAD} and me</>], ["Time", TIME["mysql-2024"]], ["Source", "731 lines in four files"]],
    videos: [["DML executor", "0:40", "dmlexecutor", dml], ["DQL executor", "1:24", "dqlexecutor", dql], ["Table description", "0:44", "tabledescription", tables]],
    links: <><DesktopDownload file="MySQL-Query-Visualizer.exe" /><Pill href={REPOS.mysql.older}>GitHub source</Pill><Pill href="/works/docs.html#mysql-docs-2024">Docs</Pill></>,
  }] },
  {
    id: "inheritance", title: "Islamic Inheritance Calculator", versions: [{
    id: "2026", line: REBUILT,
    stage: <AppStage app="inheritance-calculator" name="Inheritance Calculator" picture={PICTURES.shares} alt="The Inheritance Calculator: a star pattern divided into the shares of a wife, a mother, two sons and a daughter, with the amounts beside it" />,
    text: <><p>You build the family in a picture, and the inheritance divides into its shares while you do. Debts and the will come off first, and every share has its fraction, its amount and the reason for it.</p>
      <p>The rules are those of the version from November 2021. It is an aid for calculating. For a real case, please ask a scholar.</p></>,
    facts: [["Made with", "Python, JavaScript, WebGL"], ["Runs on", "Windows, and here in the browser"], ["Checked", "The same shares as the version of 2021 in all 246,623 families compared"], ["Source", LINES["inheritance-calculator"]]],
    lists: [["What is new", ["A picture of the family instead of a long list of questions", "What cannot be combined cannot be chosen, and it says why", "Exact fractions instead of rounded numbers", "Shares that had to be increased or reduced, before and after", "Why somebody receives a share, or nothing", "The result as a clean PDF"]]],
    pictures: [["Why a share is what it is", PICTURES.reason], ["When the shares have to be reduced", PICTURES.reduced], ["The result on paper", PICTURES.paper]],
    links: <><AppDownload repo={REPOS.inheritance} size={7} /><Pill href={REPOS.inheritance.url}>GitHub source</Pill><Pill href="/works/docs.html#inheritance-docs">Docs</Pill></>,
  }, {
    id: "2021", line: "Python, made in Grade 9",
    stage: <ProjectDemo id="inheritance" clip="Preview of the inheritance calculator running in a terminal" />,
    text: <><p>A terminal-based graphical inheritance calculator developed solely in {PYTHON}, designed to model inheritance distribution according to <A to="https://islamqa.info/en/answers/225165/rules-of-inheritance-in-islam">Islamic jurisprudence laws</A>.</p>
      <p>I presented it as my first project at my school's annual science and art exhibition in November 2021, where it placed second.</p></>,
    facts: [["Made with", "Python"], ["Result", "Second place at the school's exhibition"], ["Time", TIME["inheritance-2021"]], ["Source", "2,222 lines"]],
    lists: [
      ["What it asks for", ["13 inputs on relationship count: spouse, children, grandchildren, siblings and more", "Wealth", "Zakat", "Mehr", "Loan", "Will"]],
      ["How it shows the shares", ["Text", "Percentages and fractions of each heir's share", "Tree structure", "Table structure", "Array format", "Pie chart"]],
      ["What is in it", ["Complex validations and exceptions", "Multiple libraries for a graphical, user-friendly terminal interface", "Loading bars, colors, and emojis", "Accurately implemented Islamic inheritance laws"]],
    ],
    videos: [["Inheritance Calculator", "1:22", "inheritance", inheritance]],
    links: <><DesktopDownload file="Inheritance-Calculator.exe" /><Pill href={REPOS.inheritance.older}>GitHub source</Pill><Pill href="/works/docs.html#inheritance-docs-2021">Docs</Pill></>,
  }] },
  {
    id: "mathlab", title: "MathLab GUI", versions: [{
    id: "2026", line: REBUILT,
    stage: <AppStage app="mathlab-gui" name="MathLab GUI" picture={PICTURES.cubic} alt="MathLab GUI with a cubic equation: its curve, the three roots marked on it, and the steps of the solution" />,
    text: <><p>Ten tools in one window: a calculator for whole expressions, quadratic, cubic and quartic equations, digital storage, a clock, a timer, a stopwatch, a notepad and a student form.</p>
      <p>Change a number in an equation and its curve follows, with the roots marked on it and the steps beside it.</p></>,
    facts: [["Made with", "Python, JavaScript, WebGL"], ["Runs on", "Windows, and here in the browser"], ["Based on", <>The version of November 2023, made with {SHARIQ} and {AHMAD}</>], ["Source", LINES["mathlab-gui"]]],
    lists: [["What is new", ["One home that every tool opens out of, and Ctrl+K to jump to any of them", "Equations set as in a book, with real and complex roots", "Digital storage in steps of 1000 or 1024, in both directions", "A timer and a stopwatch that go on while you do something else", "Several notes, saved while you type", "A student form that checks what is entered, and exports to Excel"]]],
    pictures: [["The home of all tools", PICTURES.home], ["The timer", PICTURES.timer], ["Sizes in relation to each other", PICTURES.storage]],
    links: <><AppDownload repo={REPOS.mathlab} size={7} /><Pill href={REPOS.mathlab.url}>GitHub source</Pill><Pill href="/works/docs.html#gui-docs">Docs</Pill></>,
  }, {
    id: "2023", line: "Python and Tkinter, made in Grade 11",
    stage: <ProjectDemo id="mathlab" clip="Preview of the MathLab GUI calculators and tools" />,
    text: <><p>A prototype GUI application developed in {PYTHON} with {TKINTER} and {CUSTOM}, featuring mathematical calculators, time, utility, and miscellaneous modules.</p>
      <p>I presented it with {SHARIQ} and {AHMAD} at my school's annual science and art exhibition in November 2023. It was my first GUI software project and placed second.</p></>,
    facts: [["Made with", "Python, Tkinter, CustomTkinter"], ["Team", <>{SHARIQ}, {AHMAD} and me</>], ["Result", "Second place at the school's exhibition"], ["Time", TIME["mathlab-2023"]], ["Source", "2,334 lines"], ["Inside", "18 pages, 67 buttons, 117 functions, 141 validations"]],
    videos: [["MathLab GUI", "2:23", "mathlabgui", mathlab], ["About the application", "0:32", "gui_main", aboutApp], ["The code", "1:03", "gui_code", codeApp]],
    links: <><DesktopDownload file="MathLab-GUI.exe" /><Pill href={REPOS.mathlab.older}>GitHub source</Pill><Pill href="/works/docs.html#gui-docs-2023">Docs</Pill></>,
  }] },
  {
    id: "school", title: "Enhanced School Website", line: "Website, approved 16 November 2024",
    stage: <SchoolSite />,
    text: <><p>I officially presented my <A to="https://pisjes.edu.sa/">school</A>'s enhanced variant of its existing website to the school's <A to="https://www.linkedin.com/in/adnannasir/">principal and web developer</A>. The project was approved on 16 November 2024.</p>
      <p>The complete main page is right here, so it can be explored directly and compared with the school's website as it appeared on that date.</p></>,
    facts: [["Made with", "HTML, CSS, JavaScript"], ["Time", TIME.school], ["Source", "3,270 lines"]],
    lists: [["What is new", ["Dark mode", "Interactive navigation, buttons, and footer", "Modern widget shadows and visual system", "Smoother transitions and fluid animations", "Color variants and enhanced typography"]]],
    links: <><Pill href={SCHOOL}>See the website</Pill><Pill href="https://web.archive.org/web/20241116012342/https://pisjes.edu.sa/">The original on that day</Pill><Pill href="/works/docs.html#school-docs">Docs</Pill></>,
  },
  {
    id: "discord", title: "Discord bot scripts & simulators", line: "Python, Playwright and Flask, 2025 to 2026",
    text: <><p>Scripts that play the games of Discord bots, and simulators that show what a bet in them is worth before you make it. They are sorted by the bot they belong to.</p>
      <p>I have nothing to do with the people behind these bots, and all the money in them is pretend.</p></>,
    facts: [["Made with", <>{PYTHON}, <A to="https://playwright.dev/python/">Playwright</A>, <A to="https://pywebview.flowrl.com/">pywebview</A>, <A to="https://flask.palletsprojects.com/">Flask</A>, <A to="https://www.chartjs.org/">Chart.js</A></>], ["Time", TIME.discord], ["Source", "4,371 lines in five files"]],
    groups: [{
      id: "dank-memer", title: "Dank Memer", line: <><A to="https://dankmemer.lol/">Dank Memer</A> is a bot with an economy of its own: you post memes, answer trivia, fight and gamble for coins.</>,
      items: [
        {
          title: "dank_app.py", line: "The main script, December 2026",
          stage: <ProjectDemo id="dank" clip="The dashboard of dank_app.py: what two accounts have earned in 47 minutes, as numbers and as a chart" />,
          text: <><p>One window with a terminal and a live dashboard. In the terminal you choose the accounts and what they should do. The script opens a browser for each of them, sends the commands, presses the buttons that come back and reads every answer. The dashboard adds up the coins and items, draws them over time and works out what the next hours should bring.</p>
            <p>It is here to read and to look at. Discord does not allow scripts to run normal accounts, so using it can cost you yours.</p></>,
          facts: [["Inside", "A terminal, a dashboard and seven presets"], ["Source", "3,977 lines in three files"]],
        },
        { title: "Lottery simulator", line: "November 2025, 215 lines", sim: "lottery", text: <p>Choose your cash, your stake and the size of the pot. Your chance of winning is your share of the tickets, and the winner takes 75% of the pot.</p> },
        { title: "Fight betting simulator", line: "November 2025, 179 lines", sim: "fight", text: <p>Bet a percentage of your cash in every round. The bet shrinks after three wins, grows after five losses and never passes 20% of your cash.</p> },
      ],
    }],
    links: <><Pill href={REPOS.discord.url}>GitHub source</Pill><Pill href="/works/docs.html#discord-docs">Docs</Pill></>,
  },
];

const TREE = PROJECT_ENTRIES.map((entry) => {
  const id = entry.id.split("#")[1], groups = PROJECTS.find((project) => project.id === id)?.groups;
  return { id, name: entry.short, children: entry.versions?.map((one) => ({ id: `${id}-${one.id}`, name: one.name })) || groups?.map((group) => ({ id: group.id, name: group.title })) };
});

// The site itself, scrolling and all. It only takes the wheel once it has been asked to, so that
// nobody gets stuck in it on the way down the page. It is a whole page of its own, so it is loaded when the
// page stands still, and a picture of it is there until then.
function SchoolSite() {
  const [live, setLive] = useState(false), [near, setNear] = useState(false), [there, setThere] = useState(false), frame = useFit(1280);
  useEffect(() => {
    if (!("IntersectionObserver" in window)) { setNear(true); return undefined; }
    let off = () => {};
    const watch = new IntersectionObserver(([entry]) => { off(); if (entry.isIntersecting) off = whenStill(() => { watch.disconnect(); setNear(true); }); }, { rootMargin: "120% 0px" });
    watch.observe(frame.current); return () => { off(); watch.disconnect(); };
  }, [frame]);
  useEffect(() => {
    if (!live) return undefined;
    const out = (event) => { if (!frame.current?.contains(event.target)) setLive(false); };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, [live, frame]);
  return <div className="stage is-site" ref={frame} data-live={live || undefined}>
    <picture><source media="(max-width: 720px)" srcSet={schoolPhone} /><img className="as-taken" src={schoolWide} alt="" loading="lazy" /></picture>
    <iframe className="as-taken" src={near ? SCHOOL : undefined} title="The school's website, as I made it" data-there={there || undefined} onLoad={() => setThere(near)} tabIndex={live ? 0 : -1} />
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

function Pictures({ list, onLook }) {
  return <div className="recordings" data-rise="">
    <h3>A closer look</h3>
    <ul>{list.map(([title, picture]) => <li key={title}><button type="button" onClick={() => onLook({ title, picture })}>
      <span className="recording-picture"><AppPicture {...picture} alt="" /></span>
      <span className="recording-name">{title}</span>
    </button></li>)}</ul>
  </div>;
}

// What a project says about itself.
function About({ text, facts }) {
  return <div className="part-text" data-rise=""><div className="prose">{text}</div>
    <dl className="facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl></div>;
}

// Several scripts that belong together. The simulators are small enough to stand side by side.
function Group({ id, title, line, items }) {
  return <section className="part-group" id={id}>
    <header><DustText as="h3">{title}</DustText><p data-rise="">{line}</p></header>
    <div className="part-scripts">{items.map(({ title: name, line: about, stage, sim, text, facts }) => <section key={name} data-sim={sim}>
      <header data-rise=""><h4>{name}</h4><p>{about}</p></header>
      {sim ? <><div className="prose" data-rise="">{text}</div><div className="stage" data-rise=""><DankSim kind={sim} /></div></>
        : <><div data-rise="">{stage}</div><About text={text} facts={facts} /></>}
    </section>)}</div>
  </section>;
}

// Everything below the name of a project, or of one of its versions.
function Body({ stage, text, facts, lists, pictures, videos, groups, links, onLook, onWatch }) {
  return <>
    {stage && <div data-rise="">{stage}</div>}
    <About text={text} facts={facts} />
    {lists && <div className="part-lists" data-rise="" data-many={lists.length}>{lists.map(([title, points]) => <section key={title}><h3>{title}</h3><ul>{points.map((point) => <li key={point}>{point}</li>)}</ul></section>)}</div>}
    {pictures && <Pictures list={pictures} onLook={onLook} />}
    {videos && <Videos list={videos} onWatch={onWatch} />}
    {groups?.map((group) => <Group {...group} key={group.id} />)}
    <div className="pills" data-rise="">{links}</div>
  </>;
}

export default function Projects() {
  const [video, setVideo] = useState(null), [look, setLook] = useState(null);
  const names = (id) => PROJECT_ENTRIES.find((entry) => entry.id.endsWith(`#${id}`)).versions;
  return <>
    <PageHead way={[["My works", "/works/"]]} title="Projects">My projects, with their history, their demos and their documentation. Most of them run right here in the page. Three have a new version now, and the older one is still there.</PageHead>
    <div className="page-body">
      <PageTree name="Projects" items={TREE} />
      <div className="page-parts">
        {PROJECTS.map(({ id, title, line, versions, ...rest }) => <article className="part" id={id} key={id}>
          <header><DustText>{title}</DustText>{line && <p data-rise="">{line}</p>}</header>
          {versions ? <Versions of={id} title={title} list={names(id)}>{(version) => {
            const { line: about, id: year, ...one } = versions.find((other) => other.id === version.id);
            return <><p className="part-line" data-rise="">{about}</p><Body {...one} onLook={setLook} onWatch={setVideo} /></>;
          }}</Versions> : <Body {...rest} onWatch={setVideo} />}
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
    {look && <Viewer label={look.title} onClose={() => setLook(null)}><AppPicture {...look.picture} alt={look.title} loading="eager" /></Viewer>}
  </>;
}
