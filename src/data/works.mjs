// What My Works holds. The works page and the galaxy on the main page both read these lists.
import { REPOS } from "./repos.mjs";

const legacyAsset = (path) => `/old/${path}`;

export const WORKS_PAGES = [
  { id: "projects.html", key: "projects", title: "Projects", summary: "Selected work, prototypes, and deployed builds." },
  { id: "docs.html", key: "docs", title: "Docs", summary: "Source code and technical documentation." },
  { id: "certifications.html", key: "certifications", title: "Certifications", summary: "Professional credentials and learning milestones." },
  { id: "learningsources.html", key: "learningsources", title: "Learning Sources", summary: "The tools and places that shaped how I build." },
  { id: "about.html", key: "about", title: "About", summary: "About the portfolio and the person behind it." },
];

// The courses in the IBM program, in its order and with the names on the certificates. The picture of
// each is src/assets/works/courses/<slug>.webp, and its place on the page is #ibm-<slug>.
const verify = (code) => `https://www.coursera.org/account/accomplishments/verify/${code}`;
const IBM_COURSES = [
  { slug: "software-engineering", short: "Intro to software", title: "Introduction to Software Engineering", date: "September 2025", href: verify("4GVIMC29NSSD") },
  { slug: "ai-foundations", short: "AI foundations", title: "AI Foundations: How Artificial Intelligence Works", date: "February 2026", href: verify("MFTG6XZFE8LD") },
  { slug: "generative-ai", short: "Generative AI", title: "Generative AI Essentials: From Fundamentals to Real-World Applications", date: "November 2025", href: verify("CWFQRZDJMOP7") },
  { slug: "prompt-engineering", short: "Prompt engineering", title: "Prompt Engineering for Generative AI: Build Better AI Prompts", date: "December 2025", href: verify("1GTMCP2I4GAX") },
  { slug: "html-css-javascript", short: "HTML, CSS, JS", title: "Introduction to HTML, CSS, & JavaScript", date: "February 2026", href: verify("9V4CKNMEZGT5") },
  { slug: "python", short: "Python for AI", title: "Python for Data Science & AI: Hands-On Development", date: "February 2026", href: verify("YOKH16H6PL50") },
  { slug: "python-flask", short: "AI apps with Flask", title: "Build & Deploy AI Applications with Python & Flask", date: "February 2026", href: verify("JK7BJM80SXB5") },
  { slug: "generative-ai-python", short: "Generative AI apps", title: "Building Generative AI-Powered Applications with Python", date: "January 2026", href: verify("OMMMXDDOYG35") },
  { slug: "generative-ai-career", short: "AI for developers", title: "Generative AI: Elevate your Software Development Career", date: "February 2026", href: verify("2BA0EAXWY176") },
  { slug: "interview-preparation", short: "Interview prep", title: "Software Developer Career Guide and Interview Preparation", date: "February 2026", href: verify("M9JVPDSPUMEX") },
];

// A certificate can have `courses` with certificates of their own.
export const CERTIFICATIONS = [
  { id: "ibm", courses: IBM_COURSES, short: "IBM AI Dev", title: "IBM AI Developer Professional Certificate", issuer: "IBM · Coursera", date: "February 2026", image: legacyAsset("img/ibm.png"), href: "https://www.coursera.org/account/accomplishments/specialization/certificate/KZ08H9YHRFNF", body: "A beginner-friendly, career-focused program covering artificial intelligence, generative AI, Python, Flask, IBM Watson services, hands-on labs, chatbots, and practical AI-powered applications." },
  { id: "linux", short: "Linux", title: "Linux Unhatched", issuer: "Cisco · NDG", date: "November 2026", image: "/old/img/linux-unhatched.png", href: "https://www.credly.com/badges/aa2f8985-daec-40ad-9b8c-e14785037826", docs: false, body: "A Cisco Networking Academy credential, delivered with NDG, covering the Linux command line: navigating home and system directories, creating, moving and deleting files, turning repetitive commands into scripts, and managing permissions and ownership." },
  { id: "pcap", short: "PCAP", title: "PCAP – Certified Associate Python Programmer", issuer: "Python Institute", date: "August 2024", image: legacyAsset("img/pcap.png"), href: "https://www.credly.com/badges/fe90d652-5440-431e-ae78-8781988a27a7", body: "An intermediate Python credential focused on object-oriented programming, modules, exception handling, and advanced language features." },
  { id: "pcep", short: "PCEP", title: "PCEP – Certified Entry-Level Python Programmer", issuer: "Python Institute", date: "July 2023", image: legacyAsset("img/pcep.png"), href: "https://www.credly.com/badges/3c618000-5b62-40a0-96db-f98c1a3b77bd", body: "A foundational Python credential covering data types, functions, control flow, and exception handling." },
];

export const CERTIFICATE_COUNT = CERTIFICATIONS.reduce((sum, one) => sum + 1 + (one.courses?.length || 0), 0);

// The same names in the same order as on the GitHub profile (github.com/arubbinali): change both together.
// A project can have `versions`, the newest first. The address of the project itself always shows the
// newest, and every version has one of its own: projects.html#mysql is the newest Query Visualizer,
// projects.html#mysql-2024 the one of 2024. What the entry says is about the newest one.
export const PROJECT_ENTRIES = [
  { id: "projects.html#mysql", key: "projects", title: "Query Visualizer", short: "Query Visualizer", year: "2026", stack: "Python, SQL, JavaScript, WebGL", summary: "Runs SQL and shows exactly which rows it changes, old and new side by side.", versions: [
    { id: "2026", name: "December 2026", short: "Dec 2026", summary: "One workspace for the databases, the query and what it changed." },
    { id: "2024", name: "September 2024", short: "Sep 2024", stack: "Python, CustomTkinter, SQL", time: "100+ hours · 1.5 months", summary: "The original: runs MySQL queries, shows what they change and describes every table." },
  ] },
  { id: "projects.html#inheritance", key: "projects", title: "Islamic Inheritance Calculator", short: "Inheritance", year: "2026", stack: "Python, JavaScript, WebGL", summary: "Divides an inheritance into its shares while you add the family.", versions: [
    { id: "2026", name: "December 2026", short: "Dec 2026", summary: "The family as a picture you build, and every share with its reason." },
    { id: "2021", name: "November 2021", short: "Nov 2021", stack: "Python", time: "90+ hours · 29 days", summary: "The original Python program for the terminal, running in the browser." },
  ] },
  { id: "projects.html#mathlab", key: "projects", title: "MathLab GUI", short: "MathLab GUI", year: "2026", stack: "Python, JavaScript, WebGL", summary: "A calculator, equations with their curves, a timer, a notepad and more, in one window.", versions: [
    { id: "2026", name: "December 2026", short: "Dec 2026", summary: "Every tool in one window, with curves that draw themselves." },
    { id: "2023", name: "November 2023", short: "Nov 2023", stack: "Python, Tkinter", time: "120+ hours · 2 months", summary: "The original Tkinter calculator and utility suite." },
  ] },
  { id: "projects.html#school", key: "projects", title: "Enhanced School Website", short: "School website", year: "2024", stack: "HTML, CSS, JavaScript", time: "150+ hours · 2.5 months", summary: "My school's revamped website and its interface improvements." },
  { id: "projects.html#discord", key: "projects", title: "Discord bot scripts & simulators", short: "Discord bots", year: "2026", stack: "Python, Playwright, Flask", time: "2025 to 2026", summary: "A desktop app that plays Dank Memer, and two simulators of its odds." },
  { id: "projects.html#bonus", key: "projects", title: "Bonus projects", short: "Bonus", time: "2017 to 2020", summary: "Khan Academy JavaScript projects and this digital portfolio." },
];

// Here too, `versions` has the newest first, and the group itself speaks of that one.
export const DOC_GROUPS = [
  { id:"mysql-docs", icon:"server", eyebrow:"Python · SQL", title:"Query Visualizer", note:"19 files · 3,534 source lines", source:REPOS.mysql.url, project:"/works/projects.html#mysql", app:"query-visualizer", versions:[
    { id:"2026", name:"December 2026" },
    { id:"2024", name:"September 2024", note:"Four modules · 731 source lines", source:REPOS.mysql.older },
  ] },
  { id:"inheritance-docs", icon:"python", eyebrow:"Python project", title:"Islamic Inheritance Calculator", note:"14 files · 1,599 source lines", source:REPOS.inheritance.url, project:"/works/projects.html#inheritance", app:"inheritance-calculator", versions:[
    { id:"2026", name:"December 2026" },
    { id:"2021", name:"November 2021", note:"Inheritance.py · 2,222 source lines", source:REPOS.inheritance.older },
  ] },
  { id:"gui-docs", icon:"python", eyebrow:"Python · Tkinter", title:"MathLab GUI", note:"28 files · 3,608 source lines", source:REPOS.mathlab.url, project:"/works/projects.html#mathlab", app:"mathlab-gui", versions:[
    { id:"2026", name:"December 2026" },
    { id:"2023", name:"November 2023", note:"MathLab GUI.py · 2,334 source lines", source:REPOS.mathlab.older },
  ] },
  { id:"school-docs", icon:"project", eyebrow:"Web project", title:"Enhanced School Website", note:"HTML, CSS, and JavaScript · 3,380 source lines", project:"/works/projects.html#school" },
  { id:"discord-docs", icon:"python", eyebrow:"Python · Discord", title:"Discord bot scripts & simulators", note:"Dank Memer · five files, 4,371 source lines", source:REPOS.discord.url, project:"/works/projects.html#discord" },
  { id:"pcap-docs", icon:"certification", eyebrow:"Certification notes", title:"PCAP", note:"Associate Python notes · 6,257 source lines", source:"https://github.com/arubbinali/docs/blob/main/Python%20Institute/PCAP/PCAP.py", project:"/works/certifications.html#pcap" },
  { id:"pcep-docs", icon:"certification", eyebrow:"Certification notes", title:"PCEP", note:"Entry-level Python notes · 1,541 source lines", source:"https://github.com/arubbinali/docs/blob/main/Python%20Institute/PCEP/PCEP.py", project:"/works/certifications.html#pcep" },
];

export const LEARNING_GROUPS = [
  { title: "Languages", items: [["Python", "https://www.python.org"], ["Tkinter", "https://docs.python.org/3/library/tkinter.html"], ["CustomTkinter", "https://github.com/TomSchimansky/CustomTkinter"], ["SQL", "https://www.mysql.com"], ["HTML", "https://www.w3schools.com/html/"], ["CSS", "https://www.w3schools.com/css/"], ["JavaScript", "https://www.javascript.com"], ["Java", "https://www.java.com"], ["C", "https://en.wikipedia.org/wiki/C_programming_language"], ["C++", "https://en.wikipedia.org/wiki/C%2B%2B"]] },
  { title: "Websites & platforms", items: [["GitHub", "https://github.com"], ["Python Institute", "https://pythoninstitute.org"], ["Edube", "https://edube.org"], ["Stack Overflow", "https://stackoverflow.com"], ["GeeksforGeeks", "https://www.geeksforgeeks.org"], ["W3Schools", "https://www.w3schools.com"], ["Khan Academy", "https://www.khanacademy.org"], ["LeetCode", "https://leetcode.com"], ["Snakify", "https://snakify.org"], ["freeCodeCamp", "https://www.freecodecamp.org"], ["Discord", "https://discord.com"], ["Reddit", "https://reddit.com"]] },
  { title: "AI", items: [["ChatGPT", "https://openai.com/chatgpt"], ["Claude", "https://claude.ai"], ["Lovable", "https://www.lovable.dev"], ["Gemini", "https://gemini.google.com"]] },
  { title: "Editors & IDEs", items: [["Visual Studio Code", "https://code.visualstudio.com"], ["JetBrains", "https://www.jetbrains.com"]] },
];
