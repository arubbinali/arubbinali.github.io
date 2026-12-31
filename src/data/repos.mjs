// Where each project's source lives on GitHub. Every link on the site and in
// llms.txt comes from here, so a renamed repository is a one-line change.
// A repository opens with the newest version. The one before it is in a folder of its own, `older`.
const GITHUB = "https://github.com/arubbinali";

// Whether the projects show their "Download for Windows" buttons. Off until the apps can update themselves.
export const DOWNLOADS = false;

export const REPOS = {
  mysql: { title: "Query Visualizer", url: `${GITHUB}/query-visualizer`, older: `${GITHUB}/query-visualizer/tree/main/september-2024`, file: "Query-Visualizer.exe" },
  inheritance: { title: "Islamic Inheritance Calculator", url: `${GITHUB}/islamic-inheritance-calculator`, older: `${GITHUB}/islamic-inheritance-calculator/tree/main/november-2021`, file: "Inheritance-Calculator.exe" },
  mathlab: { title: "MathLab GUI", url: `${GITHUB}/mathlab-gui`, older: `${GITHUB}/mathlab-gui/tree/main/november-2023`, file: "MathLab-GUI.exe" },
  discord: { title: "Discord bot scripts & simulators", url: `${GITHUB}/dank-memer-simulators` },
  portfolio: { title: "This website", url: `${GITHUB}/arubbinali.github.io` },
};
