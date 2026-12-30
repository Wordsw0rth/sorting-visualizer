// Serves this folder and opens it in Chrome, for the other tools. Needs puppeteer-core, and CHROME if Chrome is somewhere unusual.
import puppeteer from "puppeteer-core"; import http from "node:http"; import { readFile } from "node:fs/promises"; import { extname } from "node:path";
const kinds = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
// first: as someone who opens the page for the first time, and so sees the welcome window
export async function open({ first = false } = {}) {
  const srv = http.createServer(async (q, r) => { const p = new URL(q.url, "http://x").pathname; try { const b = await readFile("." + (p === "/" ? "/index.html" : p)); r.writeHead(200, { "content-type": kinds[extname(p)] ?? "text/html" }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
  const br = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), page = await br.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && !/favicon|ERR_|Failed to load/.test(m.text()) && errors.push(m.text())); if (!first) await page.evaluateOnNewDocument(() => { try { localStorage.setItem("sorting-visualizer-welcome", Date.now()); } catch {} }); page.home = `http://localhost:${srv.address().port}/`;
  return { page, errors, close: async () => { if (errors.length) console.log("page errors:", errors.join(" | ")); await br.close(); srv.close(); } };
}
