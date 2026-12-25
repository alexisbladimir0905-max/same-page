// Sirve site/ como GitHub Pages: lectura abierta para otros sitios.
import http from "node:http"; import { readFile } from "node:fs/promises"; import path from "node:path";
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".jpg": "image/jpeg" };
const root = path.resolve("site");
http.createServer(async (q, r) => {
  let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith(path.sep)) f += "index.html";
  const h = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
  try { if (!f.startsWith(root)) throw 0; const b = await readFile(f); r.writeHead(200, { ...h, "Content-Type": T[path.extname(f)] || "application/octet-stream" }).end(b); } catch { r.writeHead(404, h).end("404"); }
}).listen(Number(process.argv[2]), "127.0.0.1");
