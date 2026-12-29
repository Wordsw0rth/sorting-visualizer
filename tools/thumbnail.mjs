// Draws preview.jpg, the picture for links: five algorithms caught halfway through the same kind of list, as shells of light that overlap.
// node tools/thumbnail.mjs [BIG.png] also saves it at twice the size.
import { open } from "./browser.mjs"; import { writeFileSync } from "node:fs";
const { page, close } = await open(); await page.goto(page.home);
const [small, big] = await page.evaluate(async () => {
  const { ALGORITHMS, SWAP, COMPARE, record, player, advance } = await import("./sorts.js"), { makeList } = await import("./lists.js"), W = 2400, H = 1254;
  const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }), out = canvas(W, H), g = out.getContext("2d"); g.fillStyle = "#0b0c0e"; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "screen";
  // which algorithm, how many numbers, how much of the sort is done, seed, middle and size
  for (const [id, n, part, seed, x, y, size] of [["selection", 64, .8, 3, .085, .33, .5], ["quick", 80, .72, 6, .325, .62, .62], ["merge", 80, .978, 5, .56, .4, .64], ["heap", 72, .6, 4, .78, .64, .57], ["radix-lsd", 60, .94, 2, .955, .27, .47]]) {
    const alg = ALGORITHMS.find((a) => a.id === id), log = record(alg, makeList("shuffled", n, seed), seed), p = player(log), hot = new Set(); advance(p, Math.floor(log.total * part)); for (let k = p.at - 3; k < p.at; k++) { hot.add(log.i[k]); if (log.kind[k] === SWAP || log.kind[k] === COMPARE) hot.add(log.j[k]); }
    const c = canvas(W, H), k = c.getContext("2d"), mid = [x * W, y * H], R = size * H, tone = (b) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(alg.colour.slice(i, i + 2), 16) * b))})`;
    for (const glow of [true, false]) for (let i = 0; i < n; i++) {
      const home = log.settled[i] <= p.at, on = hot.has(i), step = 2 * Math.PI / n, a = i * step - Math.PI / 2, far = R * (.13 + .87 * (p.a[i] + 1) / n), lit = home ? 1 : .62; if (glow && !home) continue;
      k.beginPath(); k.arc(...mid, R * .115, a + step * .07, a + step * .93); k.arc(...mid, far, a + step * .93, a + step * .07, true); k.closePath();
      if (glow) { k.globalAlpha = .55; k.fillStyle = k.shadowColor = alg.colour; k.shadowBlur = 70; } else { const f = k.createRadialGradient(...mid, R * .115, ...mid, far); f.addColorStop(0, tone(.12)); f.addColorStop(.55, tone(lit * .55)); f.addColorStop(1, on ? "#fff" : tone(lit)); k.globalAlpha = 1; k.fillStyle = f; k.shadowColor = "#fff"; k.shadowBlur = on ? 36 : 0; } k.fill();
    }
    g.drawImage(c, 0, 0);
  }
  const half = canvas(1200, 627), s = half.getContext("2d"); s.imageSmoothingQuality = "high"; s.drawImage(out, 0, 0, 1200, 627); return [half.toDataURL("image/jpeg", .9), out.toDataURL("image/png")];
});
const save = (file, url) => writeFileSync(file, Buffer.from(url.split(",")[1], "base64")); save("preview.jpg", small); if (process.argv[2]) save(process.argv[2], big); await close();
