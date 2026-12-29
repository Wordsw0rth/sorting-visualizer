// Puts a fingerprint of each file in index.html, so a reload always fetches what changed instead of an old copy: node tools/stamp.mjs
// With --check it only says whether the fingerprints are up to date, with --clean it takes them out.
import { createHash } from "node:crypto"; import { readFileSync, writeFileSync } from "node:fs";
const how = process.argv[2], mark = (f) => (how === "--clean" ? f : `${f}?v=${createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 8)}`), old = readFileSync("index.html", "utf8");
const parts = Object.fromEntries(["sorts.js", "lists.js", "looks.js", "picture.js", "sound.js"].map((f) => [`./${f}`, `./${mark(f)}`])), map = how === "--clean" ? "" : `<script type="importmap">${JSON.stringify({ imports: parts })}</script>\n`;
const now = old.replace(/<script type="importmap">.*?<\/script>\n/, "").replace(/style\.css(\?v=\w+)?/, mark("style.css")).replace(/<script type="module" src="app\.js(\?v=\w+)?"/, `${map}<script type="module" src="${mark("app.js")}"`);
if (how === "--check") { console.log(now === old ? "stamps up to date" : "run node tools/stamp.mjs"); process.exit(now === old ? 0 : 1); }
writeFileSync("index.html", now); console.log(now === old ? "nothing changed" : "index.html written");
