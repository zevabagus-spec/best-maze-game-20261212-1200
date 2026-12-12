// Tiny static server for playing Lantern Deep locally: `node serve.ts`
// serves game/ at http://localhost:8080 (Node 22, standard library only).
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("./game", import.meta.url)));
const portArg = process.argv.indexOf("--port");
const requested = portArg === -1 ? 8080 : Number(process.argv[portArg + 1]);
const port = Number.isInteger(requested) && requested > 0 && requested < 65536 ? requested : 8080;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  const relative = normalize(urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, ""));
  const filePath = join(root, relative);
  if (filePath !== root && !filePath.startsWith(root + sep)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  let stats;
  try {
    stats = statSync(filePath);
  } catch {
    res.writeHead(404).end("Not found");
    return;
  }
  if (!stats.isFile()) {
    res.writeHead(404).end("Not found");
    return;
  }
  res.writeHead(200, {
    "content-type": MIME[extname(filePath)] || "application/octet-stream",
    "content-length": stats.size,
    "cache-control": "no-store",
  });
  createReadStream(filePath).pipe(res);
}).listen(port, () => {
  console.log("Lantern Deep at http://localhost:" + port + " — Ctrl+C to stop");
});
