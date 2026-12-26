// Renders the real React pages to plain HTML at build time, so anything that
// does not run JavaScript (AI assistants, search engines, link previews) reads
// the same words a visitor sees. Nothing is written twice by hand.
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const root = path.resolve(__dirname, "..");
const src = path.join(root, "src") + path.sep;
const fromSite = Module.createRequire(path.join(root, "package.json"));

process.env.NODE_ENV = "production";
process.env.BABEL_ENV = "production";

const babel = fromSite("@babel/core");
const loadJs = Module._extensions[".js"];
const loadMjs = Module._extensions[".mjs"] || loadJs;
const compileSource = (fallback) => (module, filename) => {
  if (!filename.startsWith(src)) return fallback(module, filename);
  // import.meta only says where the workers are, and nothing starts one here.
  const { code } = babel.transformSync(fs.readFileSync(filename, "utf8").replace(/import\.meta\.url/g, '""'), {
    filename,
    babelrc: false,
    configFile: false,
    compact: false,
    presets: [[fromSite.resolve("babel-preset-react-app"), { runtime: "automatic" }]],
    plugins: [fromSite.resolve("@babel/plugin-transform-modules-commonjs")],
  });
  return module._compile(code, filename);
};
Module._extensions[".js"] = compileSource(loadJs);
Module._extensions[".mjs"] = compileSource(loadMjs);
for (const extension of [".jsx", ".ts", ".tsx"]) Module._extensions[extension] = compileSource(loadJs);
for (const extension of [".css", ".svg", ".png", ".jpg", ".webp", ".avif", ".woff2"]) Module._extensions[extension] = (module) => { module.exports = ""; };

const React = fromSite("react");
const { renderToStaticMarkup } = fromSite("react-dom/server");
const { StaticRouter } = fromSite("react-router-dom");
const { JSDOM } = fromSite("jsdom");

const SITE = "https://doaor.com";
const DROP = "svg,style,script,iframe,video,button,input,label,canvas,[aria-hidden='true'],.works-docs-index,.film-bar,.stage-start,.page-way,.page-side,.page-foot,summary i";
const KEEP = new Set(["href", "id", "lang", "dir", "alt"]);

// Keeps words, headings, lists and links; drops everything decorative.
function plain(markup, selector) {
  const { document } = new JSDOM(`<body>${markup}</body>`).window;
  const content = document.querySelector(selector);
  if (!content) throw new Error(`Nothing matched ${selector}`);
  content.querySelectorAll(DROP).forEach((node) => node.remove());
  content.querySelectorAll("br").forEach((node) => node.replaceWith(" "));
  content.querySelectorAll("dt").forEach((node) => node.append(": "));
  content.querySelectorAll("strong,small,em,span,summary,time,code").forEach((node) => node.after(" "));
  content.querySelectorAll("a").forEach((node) => node.childNodes.forEach((child) => { if (child.nodeType === 3) child.textContent = child.textContent.replace(/\s*[\u2197\u2192]\s*$/, ""); }));
  content.querySelectorAll("a b,a i").forEach((node) => { if (/^\s*\u2197\s*$/.test(node.textContent)) node.remove(); });
  content.querySelectorAll("img").forEach((node) => node.remove());
  content.querySelectorAll("*").forEach((node) => {
    [...node.attributes].forEach(({ name }) => { if (!KEEP.has(name)) node.removeAttribute(name); });
    const href = node.getAttribute("href");
    if (href && href.startsWith("/")) node.setAttribute("href", SITE + href);
  });
  for (let changed = true; changed;) {
    changed = false;
    content.querySelectorAll("div,span,p,ul,section,nav,header,details,summary,i,a,h2,h3").forEach((node) => {
      if (!node.textContent.trim()) { node.remove(); changed = true; }
    });
  }
  return content;
}

// The same content as Markdown, for llms-full.txt.
function markdown(node) {
  const walk = (item) => {
    if (item.nodeType === 3) return item.textContent.replace(/\s+/g, " ");
    if (item.nodeType !== 1) return "";
    const inner = [...item.childNodes].map(walk).join("");
    const text = inner.trim();
    if (!text) return "";
    switch (item.tagName) {
      case "H1": return `\n\n## ${text}\n\n`;
      case "H2": return `\n\n### ${text}\n\n`;
      case "H3": return `\n\n#### ${text}\n\n`;
      case "LI": return `\n- ${text}`;
      case "A": { const [name, ...rest] = text.split("\n"); return ` [${name}](${item.getAttribute("href")}) ${rest.join("\n")}`; }
      case "BR": return " ";
      case "P": case "DIV": case "SECTION": case "ARTICLE": case "HEADER": case "UL": case "DETAILS": case "SUMMARY": case "SMALL": case "NAV": return `\n\n${text}\n\n`;
      default: return inner;
    }
  };
  return walk(node).replace(/[ \t]+/g, " ").replace(/ ([.,;:)])/g, "$1").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

const page = (file) => require(path.join(root, "src", "pages", file)).default;
const RENDER = {
  works: { load: () => page("works.jsx"), selector: ".page" },
  about: { load: () => page("about.jsx"), selector: ".page" },
  history: { load: () => page("history.jsx"), selector: ".page" },
};

function renderPage(route) {
  const kind = route.split("/").filter(Boolean)[0];
  const entry = RENDER[kind];
  if (!entry) return null;
  const element = React.createElement(StaticRouter, { location: route }, React.createElement(entry.load()));
  const content = plain(renderToStaticMarkup(element), entry.selector);
  return { html: content.innerHTML, markdown: markdown(content) };
}

module.exports = { renderPage };
