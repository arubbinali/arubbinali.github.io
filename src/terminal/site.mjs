// The site map the terminal may speak about. Routes are the real ones:
// sections mirror GATEWAY_DESTINATIONS (src/pages/gateway.jsx) and the <Route>
// list in src/App.js; Light's pages are the library sections from
// src/pages/light.jsx (DIRECTORY); My Works' pages are WORKS_PAGES from
// src/pages/works.jsx. Nothing here is invented.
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
];
