import { access, cp, readdir, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const buildRoot = join(projectRoot, "build");

await access(join(buildRoot, "llms.txt")).catch(() => { throw new Error("The build is missing or unfinished. Run npm run build first."); });
// Old fingerprinted bundles are never requested again; without this every
// deploy adds another copy to the repository.
await rm(join(projectRoot, "static"), { recursive: true, force: true });
await rm(join(projectRoot, "demos", "files"), { recursive: true, force: true }); // the apps, in a folder named after their version

for (const entry of await readdir(buildRoot)) {
  await cp(join(buildRoot, entry), join(projectRoot, entry), {
    recursive: true,
    force: true,
  });
}

console.log("Production build synced to the main-branch root used by GitHub Pages.");
