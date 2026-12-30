// Takes pictures of moments: node tools/shots.mjs OUT_DIR NAME:HASH:PART[:WIDTHxHEIGHT[:SCALE]] ... with PART from 0 to 1, or a number of seconds after the end written as +1.5
import { open } from "./browser.mjs"; import { mkdir } from "node:fs/promises";
const [out, ...list] = process.argv.slice(2); await mkdir(out, { recursive: true }); const { page, close } = await open();
for (const one of list) {
  const [name, hash, part, size = "1440x860", scale = 1] = one.split(":"), [w, h] = size.split("x").map(Number); await page.setViewport({ width: w, height: h, deviceScaleFactor: +scale }); await page.goto("about:blank"); await page.goto(page.home + "#" + hash);
  await page.waitForFunction(() => window.sorting?.state.views[0].total); await page.evaluate(async (p) => {
    await document.fonts.ready; const s = window.sorting; s.manual = true; document.getElementById("play").click(); const go = p.startsWith("+") ? 1 : +p; s.jump(go - .001); for (let i = 0; i < 6; i++) s.step(.012 / s.state.speed); if (p.startsWith("+")) for (let t = 0; t < +p; t += .02) s.step(.02);
  }, part); await page.screenshot({ path: `${out}/${name}.png` });
}
await close();
