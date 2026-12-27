// The test page of the nebula flight, for this computer only:  node _prototype/flight/serve.mjs
// The page is not a file, it only exists in here, and GitHub leaves out folders that begin with an
// underscore. So it can't get into the build or onto the site.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { page } from "./page.mjs";

const port = Number(process.argv[2]) || 3100;
createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://localhost"), send = (code, type, body = "") => { response.writeHead(code, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store" }); response.end(body); };
  if (pathname === "/") return send(200, "text/html", page);
  if (!/^\/flight\/[a-z]+\.js$/.test(pathname)) return send(404, "text/plain", "Not here");
  try { return send(200, "text/javascript", await readFile(join(import.meta.dirname, basename(pathname)))); } catch { return send(404, "text/plain", "Not here"); }
}).listen(port, "127.0.0.1", () => console.log(`Nebula flight: http://localhost:${port}`));
