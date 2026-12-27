// Python beside the page, for the versions of the apps on doaor.com. There is no window and no
// server there: Pyodide runs the very same functions as the app for Windows.
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/";
let python = null, hear = null, keeps = false, again = false;

// If its machine code gets lost on the way, Pyodide says nothing and waits forever. So this listens.
const broken = new Promise((_, fail) => {
  const make = WebAssembly.instantiateStreaming;
  WebAssembly.instantiateStreaming = (...given) => make.apply(WebAssembly, given).catch((error) => { fail(error); throw error; });
});
broken.catch(() => {});

async function begin({ files, name, packages }) {
  importScripts(`${PYODIDE}pyodide.js`);
  const kept = `/kept/${name}`;
  const [one, code] = await Promise.all([
    Promise.race([loadPyodide({ indexURL: PYODIDE, env: { HOME: "/home/pyodide", ENHANCED_DATA: kept } }), broken]),
    fetch(files).then((answer) => { if (!answer.ok) throw new Error(`${files}: ${answer.status}`); return answer.arrayBuffer(); }),
  ]);
  python = one;
  if (packages.length) await python.loadPackage(packages, { messageCallback() {} });
  const { FS } = python;
  // What the app remembers is kept in this browser.
  FS.mkdirTree(kept);
  FS.mkdirTree("/out");
  FS.mount(FS.filesystems.IDBFS, {}, kept);
  await new Promise((done) => FS.syncfs(true, () => done()));
  python.unpackArchive(code, "zip", { extractDir: "/app" });
  hear = python.runPython(`
import json, sys
sys.path.insert(0, "/app")
from app import app
from js import postMessage
app.ears.append(lambda message: postMessage(json.dumps(message, ensure_ascii=False, default=str)))
app.warm()
lambda text: app.dispatch(json.loads(text), lambda answer: postMessage(json.dumps(answer, ensure_ascii=False, default=str)))
`);
}

// A file that was saved goes to the page, which hands it over as a download.
function giveFiles() {
  const { FS } = python;
  for (const name of FS.readdir("/out")) {
    if (name === "." || name === "..") continue;
    const data = FS.readFile(`/out/${name}`);
    FS.unlink(`/out/${name}`);
    postMessage({ file: name, data }, [data.buffer]);
  }
}
function keep() {
  if (keeps) { again = true; return; }
  keeps = true;
  python.FS.syncfs(false, () => { keeps = false; if (again) { again = false; keep(); } });
}

let begun = null;
onmessage = async ({ data }) => {
  if (data.begin) {
    begun = begin(data.begin).then(() => postMessage({ ready: true }), (error) => postMessage({ failed: String(error?.message || error) }));
    return;
  }
  await begun;
  if (!hear) return;
  hear(data);
  giveFiles();
  keep();
};
