// Draws preview.jpg, the picture for links: the page itself, without its menus, while heap sort is at work on 32 numbers.
// node tools/thumbnail.mjs [BIG.png] also saves it larger. SEED and STEP choose another list and moment, LATE is how many seconds later the glow is.
import { open } from "./browser.mjs"; import { readFile, writeFile } from "node:fs/promises";
const { SEED = 986717, STEP = 54, LATE = .004, OUT = "preview.jpg" } = process.env, { page, close } = await open(); await page.setViewport({ width: 436, height: 228, deviceScaleFactor: 5 });
// The page draws at most two pixels per point, which is plenty on a screen. Here every bar should be sharp.
const app = await readFile("app.js", "utf8"), sharp = app.replace("Math.min(devicePixelRatio || 1, 2)", "5"); if (sharp === app) throw new Error("app.js no longer limits the pixels where this looks for it");
await page.setRequestInterception(true); page.on("request", (q) => (new URL(q.url()).pathname === "/app.js" ? q.respond({ contentType: "text/javascript", body: sharp }) : q.continue()));
await page.goto(`${page.home}#heap-32-shuffled-${SEED}-bars`); await page.waitForFunction(() => window.sorting?.state.views[0].total);
await page.addStyleTag({ content: "header,footer,.lesson,.about,#wait{display:none!important}main,#picture,#views,.view,.body,.area{position:fixed!important;inset:0!important;margin:0!important;border:0!important;width:100%!important;height:100%!important}" });
await page.evaluate((step, late) => {
  const { sorting } = window, { rate, finish } = sorting.state, when = step / rate + late; sorting.manual = true; document.getElementById("play").click();
  sorting.jump(Math.max(0, when - .5) / finish); for (let i = 0; i < 30; i++) sorting.step(1 / 60);      // the last half second as it plays, for the glow
}, +STEP, +LATE);
const big = await page.screenshot({ encoding: "base64" }); if (process.argv[2]) await writeFile(process.argv[2], Buffer.from(big, "base64"));
const small = await page.evaluate(async (data) => { const i = new Image(); i.src = "data:image/png;base64," + data; await i.decode(); const c = Object.assign(document.createElement("canvas"), { width: 1200, height: 627 }), g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, 1200, 627); return c.toDataURL("image/jpeg", .92).split(",")[1]; }, big);
await writeFile(OUT, Buffer.from(small, "base64")); await close();
