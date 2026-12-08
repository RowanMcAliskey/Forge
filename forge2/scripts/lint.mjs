import { readdir, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
for (const file of await readdir("src")) {
  const text = await readFile("src/" + file, "utf8");
  if (/\beval\s*\(|\bdebugger\b/.test(text))
    throw Error("Unsafe/debug code: " + file);
}
for (const file of [
  "public/sw.js",
  ...(await readdir("scripts"))
    .filter((f) => f.endsWith(".mjs"))
    .map((f) => "scripts/" + f),
])
  execFileSync(process.execPath, ["--check", file]);
console.log(
  "Source hygiene and JavaScript syntax checks passed. Strict TypeScript is checked separately.",
);
