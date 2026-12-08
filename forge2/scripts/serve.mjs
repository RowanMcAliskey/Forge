import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname } from "node:path";
const root = resolve("..");
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
};
createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    if (path === "/") path = "/v2/";
    if (path.startsWith("/v2/")) path = path.replace("/v2/", "/v2/dist/");
    let file = resolve(root, "." + path);
    if (!file.startsWith(root + "/")) throw Error();
    if ((await stat(file)).isDirectory()) file += "/index.html";
    res.setHeader(
      "Content-Type",
      mime[extname(file)] ?? "application/octet-stream",
    );
    res.setHeader("Cache-Control", "no-cache");
    res.end(await readFile(file));
  } catch {
    res.statusCode = 404;
    res.end("Not found");
  }
}).listen(
  Number(process.env.PORT ?? 4173),
  process.env.HOST ?? "127.0.0.1",
  () =>
    console.log(
      `Forge: http://${process.env.HOST ?? "127.0.0.1"}:${process.env.PORT ?? 4173}/v2/`,
    ),
);
