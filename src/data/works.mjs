// What My Works holds. The works page and the galaxy on the main page both read these lists.
import { REPOS } from "./repos.mjs";

const legacyAsset = (path) => `https://doaor.com/old/${path}`;

export const WORKS_PAGES = [
  { id: "projects.html", key: "projects", title: "Projects", summary: "Selected work, prototypes, and deployed builds." },
  { id: "docs.html", key: "docs", title: "Docs", summary: "Source code and technical documentation." },
  { id: "certifications.html", key: "certifications", title: "Certifications", summary: "Professional credentials and learning milestones." },
  { id: "learningsources.html", key: "learningsources", title: "Learning Sources", summary: "The tools and places that shaped how I build." },
  { id: "about.html", key: "about", title: "About", summary: "About the portfolio and the person behind it." },
];

export const CERTIFICATIONS = [
  { id: "ibm", short: "IBM AI Dev", title: "IBM AI Developer Professional Certificate", issuer: "IBM · Coursera", date: "February 2026", image: legacyAsset("img/ibm.png"), href: "https://www.coursera.org/account/accomplishments/specialization/certificate/KZ08H9YHRFNF", body: "A beginner-friendly, career-focused program covering artificial intelligence, generative AI, Python, Flask, IBM Watson services, hands-on labs, chatbots, and practical AI-powered applications." },
  { id: "linux", short: "Linux", title: "Linux Unhatched", issuer: "Cisco · NDG", date: "November 2026", image: "/old/img/linux-unhatched.png", href: "https://www.credly.com/badges/aa2f8985-daec-40ad-9b8c-e14785037826", docs: false, body: "A Cisco Networking Academy credential, delivered with NDG, covering the Linux command line: navigating home and system directories, creating, moving and deleting files, turning repetitive commands into scripts, and managing permissions and ownership." },
  { id: "pcap", short: "PCAP", title: "PCAP – Certified Associate Python Programmer", issuer: "Python Institute", date: "August 2024", image: legacyAsset("img/pcap.png"), href: "https://www.credly.com/badges/fe90d652-5440-431e-ae78-8781988a27a7", body: "An intermediate Python credential focused on object-oriented programming, modules, exception handling, and advanced language features." },
  { id: "pcep", short: "PCEP", title: "PCEP – Certified Entry-Level Python Programmer", issuer: "Python Institute", date: "July 2023", image: legacyAsset("img/pcep.png"), href: "https://www.credly.com/badges/3c618000-5b62-40a0-96db-f98c1a3b77bd", body: "A foundational Python credential covering data types, functions, control flow, and exception handling." },
];

export const PROJECT_ENTRIES = [
  { id: "projects.html#school", key: "projects", title: "School Site", short: "School site", time: "150+ hours · 2.5 months", summary: "My school's revamped website and its interface improvements." },
  { id: "projects.html#inheritance", key: "projects", title: "Islamic Inheritance Calculator", short: "Inheritance", time: "90+ hours · 29 days", summary: "Run the original Python terminal application in the browser." },
  { id: "projects.html#mathlab", key: "projects", title: "Mathematical & Utility GUI", short: "MathLab GUI", time: "120+ hours · 2 months", summary: "The original Tkinter calculator and utility suite." },
  { id: "projects.html#mysql", key: "projects", title: "SQL Query Executor", short: "SQL Executor", time: "100+ hours · 1.5 months", summary: "The original MySQL Query Executor and Visualizer prototype." },
  { id: "projects.html#bonus", key: "projects", title: "Bonus projects", short: "Bonus", time: "2017 to 2020", summary: "Khan Academy JavaScript projects and this digital portfolio." },
];

export const DOC_GROUPS = [
  { id:"school-docs", icon:"project", eyebrow:"Web project", title:"My School's Revamped Website", note:"HTML, CSS, and JavaScript · 3,270 source lines", project:"/works/projects.html#school" },
  { id:"inheritance-docs", icon:"python", eyebrow:"Python project", title:"Islamic Inheritance Calculator", note:"Inheritance.py · 2,222 source lines", source:REPOS.inheritance.url, project:"/works/projects.html#inheritance" },
  { id:"gui-docs", icon:"python", eyebrow:"Python · Tkinter", title:"Mathematical & Utility GUI", note:"MathLab GUI.py · 2,334 source lines", source:REPOS.mathlab.url, project:"/works/projects.html#mathlab" },
  { id:"mysql-docs", icon:"server", eyebrow:"Python · SQL", title:"MySQL Query Executor & Visualizer", note:"Four modules · 731 source lines", source:REPOS.mysql.url, project:"/works/projects.html#mysql" },
  { id:"pcap-docs", icon:"certification", eyebrow:"Certification notes", title:"PCAP", note:"Associate Python notes · 6,257 source lines", source:"https://github.com/arubbinali/docs/blob/main/Python%20Institute/PCAP/PCAP.py", project:"/works/certifications.html#pcap" },
  { id:"pcep-docs", icon:"certification", eyebrow:"Certification notes", title:"PCEP", note:"Entry-level Python notes · 1,541 source lines", source:"https://github.com/arubbinali/docs/blob/main/Python%20Institute/PCEP/PCEP.py", project:"/works/certifications.html#pcep" },
];

export const LEARNING_GROUPS = [
  { title: "Languages", items: [["Python", "https://www.python.org"], ["Tkinter", "https://docs.python.org/3/library/tkinter.html"], ["CustomTkinter", "https://github.com/TomSchimansky/CustomTkinter"], ["SQL", "https://www.mysql.com"], ["HTML", "https://www.w3schools.com/html/"], ["CSS", "https://www.w3schools.com/css/"], ["JavaScript", "https://www.javascript.com"], ["Java", "https://www.java.com"], ["C", "https://en.wikipedia.org/wiki/C_programming_language"], ["C++", "https://en.wikipedia.org/wiki/C%2B%2B"]] },
  { title: "Websites & platforms", items: [["GitHub", "https://github.com"], ["Python Institute", "https://pythoninstitute.org"], ["Edube", "https://edube.org"], ["Stack Overflow", "https://stackoverflow.com"], ["GeeksforGeeks", "https://www.geeksforgeeks.org"], ["W3Schools", "https://www.w3schools.com"], ["Khan Academy", "https://www.khanacademy.org"], ["LeetCode", "https://leetcode.com"], ["Snakify", "https://snakify.org"], ["freeCodeCamp", "https://www.freecodecamp.org"], ["Discord", "https://discord.com"], ["Reddit", "https://reddit.com"]] },
  { title: "AI", items: [["ChatGPT", "https://openai.com/chatgpt"], ["Claude", "https://claude.ai"], ["Lovable", "https://www.lovable.dev"], ["Gemini", "https://gemini.google.com"]] },
  { title: "Editors & IDEs", items: [["Visual Studio Code", "https://code.visualstudio.com"], ["JetBrains", "https://www.jetbrains.com"]] },
];
