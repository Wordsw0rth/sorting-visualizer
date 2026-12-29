// Draws preview.jpg, the picture for links: quick sort and heap sort on the same list, on top of each other. One has the small numbers in place, the other the large ones,
// and the line shows where the rest will go. node tools/thumbnail.mjs [BIG.png] also saves it at twice the size.
import { open } from "./browser.mjs"; import { writeFileSync } from "node:fs";
const { page, close } = await open(); await page.goto(page.home);
const [small, big] = await page.evaluate(async () => {
  const { ALGORITHMS, record, player, advance } = await import("./sorts.js"), { makeList } = await import("./lists.js"), W = 2400, H = 1254, n = 64, seed = 9, wide = W / n, tall = H * .8;
  const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }), out = canvas(W, H), g = out.getContext("2d"); g.fillStyle = "#101113"; g.fillRect(0, 0, W, H);
  const high = (v) => 30 + v * tall, sides = [["heap", .46, "#8f6bff"], ["quick", .6, "#ffc23d"]].map(([id, part, colour]) => { const log = record(ALGORITHMS.find((a) => a.id === id), makeList("shuffled", n, seed), seed), p = player(log); advance(p, Math.floor(log.total * part)); return { colour, a: p.a, home: [...log.settled].map((t) => t <= p.at), hot: [log.i[p.at - 1], log.kind[p.at - 1] === 0 || log.kind[p.at - 1] === 2 ? log.j[p.at - 1] : -1] }; });
  const bar = (i, v, top, low, glow) => { const h = high(v), f = g.createLinearGradient(0, H - h, 0, H); f.addColorStop(0, top); f.addColorStop(1, low); g.fillStyle = f; g.shadowColor = top; g.shadowBlur = glow; g.beginPath(); g.roundRect(i * wide + wide * .1, H - h, wide * .8, h + 20, 8); g.fill(); g.shadowBlur = 0; };
  sides.forEach((s, k) => { for (let i = 0; i < n; i++) if (!s.home[i] && !s.hot.includes(i)) { const v = (s.a[i] + 1) / n, z = 58 + 52 * v; g.globalAlpha = k ? .7 : .85; bar(i, v, `rgb(${z},${z + 1},${z + 4})`, "rgb(30,31,34)", 0); } });
  for (const s of sides) { const tone = (b) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(s.colour.slice(i, i + 2), 16) * b))})`; for (let i = 0; i < n; i++) if (s.home[i] || s.hot.includes(i)) { const on = s.hot.includes(i); g.globalAlpha = on ? .95 : .84; bar(i, (s.a[i] + 1) / n, s.colour, tone(on ? .45 : .2), on ? 46 : 0); } }
  g.globalAlpha = 1; g.lineCap = "round"; const x = (i) => (i + .5) * wide, y = (i) => H - high((i + 1) / n); for (const [w, c, blur] of [[7, "rgba(255,255,255,.92)", 34]]) { g.lineWidth = w; g.strokeStyle = c; g.shadowColor = "rgba(255,255,255,.8)"; g.shadowBlur = blur; g.beginPath(); g.moveTo(x(-1), y(-1)); g.lineTo(x(n), y(n)); g.stroke(); } g.shadowBlur = 0;
  const half = canvas(1200, 627), s = half.getContext("2d"); s.imageSmoothingQuality = "high"; s.drawImage(out, 0, 0, 1200, 627); return [half.toDataURL("image/jpeg", .92), out.toDataURL("image/png")];
});
const save = (file, url) => writeFileSync(file, Buffer.from(url.split(",")[1], "base64")); save("preview.jpg", small); if (process.argv[2]) save(process.argv[2], big); await close();
