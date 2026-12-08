import { cp, readdir, stat, writeFile, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
await cp("public", "dist", { recursive: true });
const files = await readdir("dist");
if (!files.includes("app.js")) throw Error("TypeScript output missing");
const hash = createHash("sha256");
for (const f of [
  "app.js",
  "domain.js",
  "seed.js",
  "storage.js",
  "style.css",
  "index.html",
])
  hash.update(await readFile("dist/" + f));
const version = hash.digest("hex").slice(0, 12);
const sw = await readFile("public/sw.js", "utf8");
await writeFile(
  "dist/sw.js",
  sw.replace("forge-v2-20261207-1", "forge-v2-" + version),
);
await writeFile(
  "dist/build.json",
  JSON.stringify({
    version: "2.0.0",
    cache: version,
    builtAt: new Date().toISOString(),
  }),
);
console.log(
  `Built ${files.length} app entries; artwork ${(await stat("dist/art/today-waterfront.jpg")).size} bytes.`,
);
