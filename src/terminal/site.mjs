// The site map the terminal may speak about. Routes are the real ones:
// sections mirror GATEWAY_DESTINATIONS (src/pages/gateway.jsx) and the <Route>
// list in src/App.js; Light's pages are the library sections from
// src/light/library.js (DIRECTORY); My Works' pages are WORKS_PAGES from
// src/data/works.mjs. Nothing here is invented.
export const SITE = [
  {
    id: "light",
    label: "Light",
    route: "/main",
    pages: [
      { id: "signs", title: "Introduction", route: "/light/signs" },
      { id: "become-muslim", title: "New to Islam", route: "/light/become-muslim" },
      { id: "creator", title: "Proofs", route: "/light/creator" },
      { id: "aisha-six", title: "Refutations", route: "/light/aisha-six" },
      { id: "sources", title: "Sources", route: "/light/sources" },
      { id: "open-your-heart", title: "Too chad to be wrong", route: "/light/open-your-heart" },
    ],
  },
  {
    id: "works",
    label: "My Works",
    route: "/works/",
    pages: [
      { id: "projects.html", title: "Projects", route: "/works/projects.html" },
      { id: "docs.html", title: "Docs", route: "/works/docs.html" },
      { id: "certifications.html", title: "Certifications", route: "/works/certifications.html" },
      { id: "learningsources.html", title: "Learning Sources", route: "/works/learningsources.html" },
      { id: "about.html", title: "About", route: "/works/about.html" },
    ],
  },
  { id: "software", label: "Software", route: "/software", pages: [] },
  { id: "stats", label: "Stats", route: "/stats", pages: [] },
  { id: "about", label: "About", route: "/about", pages: [] },
  { id: "notes", label: "Notes", route: "/notes", pages: [] },
  { id: "trl", label: "TRL", route: "/trl", pages: [] },
];

// Facts the terminal can print about the person behind the site. They repeat
// what /works and the CV already say: update them together.
export const PROFILE = {
  name: "Arub bin Ali",
  headline: "Software Engineering student at Monash University Malaysia",
  bio: ["Python developer with remote internship experience, building GUI applications, web systems and database tools. Focused on AI."],
  projects: [
    { id: "school", title: "School website revamp", year: "2024", stack: "HTML, CSS, JavaScript" },
    { id: "mysql", title: "MySQL Query Executor & Visualizer", year: "2024", stack: "Python, CustomTkinter, SQL" },
    { id: "mathlab", title: "Mathematical & Utility GUI", year: "2023", stack: "Python, Tkinter" },
    { id: "inheritance", title: "Islamic Inheritance Calculator", year: "2021", stack: "Python" },
  ].map((project) => ({ ...project, route: `/works/projects.html#${project.id}` })),
  certifications: [
    { title: "Linux Unhatched", date: "Nov 2026", href: "https://www.credly.com/badges/aa2f8985-daec-40ad-9b8c-e14785037826" },
    { title: "IBM AI Developer Professional Certificate", date: "Feb 2026", href: "https://www.coursera.org/account/accomplishments/specialization/certificate/KZ08H9YHRFNF" },
    { title: "PCAP Associate Python Programmer", date: "Aug 2024", href: "https://www.credly.com/badges/fe90d652-5440-431e-ae78-8781988a27a7" },
    { title: "PCEP Entry-Level Python Programmer", date: "Jul 2023", href: "https://www.credly.com/badges/3c618000-5b62-40a0-96db-f98c1a3b77bd" },
  ],
  skills: [
    ["Languages", "Python, SQL, JavaScript, HTML, CSS"],
    ["Interfaces", "Tkinter, CustomTkinter, React, Tailwind CSS"],
    ["Web", "Flask, WordPress"],
    ["AI", "generative AI, chatbots, IBM Watson"],
    ["Tools", "MySQL, Linux, GitHub"],
  ],
  contact: [
    ["Email", "arubbinali@outlook.com", "mailto:arubbinali@outlook.com"],
    ["LinkedIn", "linkedin.com/in/arubbinali", "https://www.linkedin.com/in/arubbinali/"],
    ["GitHub", "github.com/arubbinali", "https://github.com/arubbinali"],
    ["Discord", "doaor", null],
  ],
};
