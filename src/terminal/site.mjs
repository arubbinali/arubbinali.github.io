// What is in Light, until the texts themselves are there: they only come once it is unlocked.
export const LIGHT_PAGES = [
  { id: "signs", name: "Introduction", line: "The signs in the horizons.", route: "/light/signs" },
  { id: "become-muslim", name: "New to Islam", line: "The testimony of faith and how to enter Islam.", route: "/light/become-muslim" },
  { id: "creator", name: "Proofs", line: "Why existence, order, and dependence point to the Creator.", route: "/light/creator" },
  { id: "aisha-six", name: "Refutations", line: "Claims, examined.", route: "/light/aisha-six" },
  { id: "sources", name: "Sources", line: "The references, texts, and works used throughout this library.", route: "/light/sources" },
  { id: "open-your-heart", name: "Too chad to be wrong", line: "A word between us.", route: "/light/open-your-heart" },
];

// Facts about the person behind the site, for the terminal and for the pages readers without
// JavaScript get. They repeat what /works and the CV already say: update them together. The
// terminal itself says neither the name nor the headline.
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
