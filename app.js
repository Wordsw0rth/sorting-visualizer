import { ALGORITHMS, READ, SWAP, WRITE, record, player, advance, rewind } from "./sorts.js";
import { ORDERS, makeList } from "./lists.js";
import { LOOKS, look, outline, weave } from "./looks.js";
import { createPicture } from "./picture.js";
import { createSound } from "./sound.js";

const SIZES = [5, 8, 16, 32, 64, 128, 256, 512, 1024], DRAW = 1.1, REST = 1.6;       // DRAW: seconds the line takes to run over the finished picture. REST: seconds before "Play all" goes on
const $ = (id) => document.getElementById(id), canvas = $("picture"), still = matchMedia("(prefers-reduced-motion: reduce)");
const kept = (() => { try { return JSON.parse(localStorage.getItem("sorting-visualizer")) ?? {}; } catch { return {}; } })();
const keep = () => { try { localStorage.setItem("sorting-visualizer", JSON.stringify({ algs: views.map((v) => v.alg.id), size: before || size, order, picture, speed, loud })); } catch {} };
const whole = (n) => Math.round(n).toLocaleString("en"), rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), find = (id, or) => ALGORITHMS.find((a) => a.id === id) ?? ALGORITHMS.find((a) => a.id === or);
const fresh = () => 1 + Math.floor(Math.random() * 1e6);

const paint = createPicture(canvas);
let order = ORDERS.some(([o]) => o === kept.order) ? kept.order : "shuffled", size = SIZES.includes(kept.size) ? kept.size : innerWidth < 700 ? 128 : 256, seed = fresh(), before = 0, picture = LOOKS.some(([l]) => l === kept.picture) ? kept.picture : "bars";      // before: the size to go back to after Bogosort
let race = false, tour = false, speed = kept.speed >= 1 / 16 && kept.speed <= 8 ? kept.speed : 1, sound = null, loud = kept.loud !== false;
let clock = 0, rate = 1, finish = 1, playing = false, single = false, px = 1, dirty = true;      // rate: steps per second, the same for both sides of a race. single: the last move was one step, so only that step glows

// ---------- the one or two lists, each with its own algorithm ----------
const views = ["quick", "merge"].map((d, i) => {
  const el = document.createElement("section"); el.className = "view";
  el.innerHTML = `<header><div class="pick"><select aria-label="Algorithm"></select><button class="info" aria-label="How it works" aria-expanded="false"><i>i</i></button></div><p class="stats"><span class="placed" title="Numbers that have reached their final place"></span><span class="accesses" title="Every time it reads or writes a number in the list"></span><span class="comparisons" title="Every time it asks which of two numbers is larger"></span></p><div class="about" role="status" hidden></div></header><div class="area"></div>`;
  const v = { i, el, alg: find(kept.algs?.[i], d), pick: el.querySelector("select"), info: el.querySelector(".info"), about: el.querySelector(".about"), area: el.querySelector(".area"), stats: Object.fromEntries([...el.querySelectorAll(".stats span")].map((s) => [s.className, s])), box: { x: 0, y: 0, w: 1, h: 1 }, log: null, time: 1, found: false, high: null };
  for (const a of ALGORITHMS) v.pick.add(new Option(a.name, a.id)); v.pick.value = v.alg.id;
  v.pick.onchange = () => { stopTour(); choose(v, v.pick.value); keep(); show(true); }; v.info.onclick = () => explain(v, v.about.hidden); v.area.onclick = toggle; return v;
});
const shown = () => (race ? views : views.slice(0, 1));

function choose(v, id) { v.alg = find(id); v.pick.value = v.alg.id; fit(); explain(v, !v.about.hidden); }
// Bogosort on its own gets five numbers, as it would never finish with more. The next algorithm gets the old number back.
function fit() { const few = !race && views[0].alg.few; if (few && !before) { before = size; size = 5; } else if (!few && before) { size = before; before = 0; } $("size").value = size; }

// How long a sort of so many steps should take on the screen.
const lasts = (n) => 5 + 9 * Math.min(1.6, Math.sqrt(n / 5e4));
function show(play) {
  const on = shown(), list = (v) => makeList(order, size, seed, v.alg);
  for (const v of on) if (!v.alg.few || !race) v.log = record(v.alg, list(v), seed, v.alg.few ? 3000 : undefined);
  // In a race Bogosort goes on a little longer than the other one, and then it has to give up.
  if (race) for (const v of on) if (v.alg.few) { const other = views[1 - v.i]; v.log = record(v.alg, list(v), seed + v.i, other.alg.few ? 3000 : Math.max(200, Math.ceil(other.log.total * 1.3))); }
  const all = Math.max(1, ...on.map((v) => v.log.total)); rate = Math.min(all / lasts(all), size < 64 ? size * 12 : Infinity);      // with few numbers the steps stay slow enough to follow
  for (const v of on) { v.time = v.log.total / rate; v.play = player(v.log); v.touched = new Float32Array(size).fill(-1e9); v.white = new Float32Array(size); v.dx = new Float32Array(size); v.dy = new Float32Array(size); v.data = new Float32Array(size * paint.size); v.weave = null; v.high = null; v.el.style.setProperty("--c", v.alg.colour); }
  finish = Math.max(...on.map((v) => v.time)) + DRAW; begin(play); mark();
}
function begin(play) { single = false; playing = play; clock = 0; for (const v of shown()) v.found = false; dirty = true; }

// ---------- one moment ----------
const at = (v, t = clock) => Math.min(v.log.total, Math.floor(t * rate + 1e-6));
// Brings the numbers of a side to the present step. glide: moved numbers slide to their new place, if there is time to see it.
function follow(v, glide) {
  const p = v.play, to = at(v), n = size, slide = glide && !v.jumped && !still.matches && rate * speed < 40; if (to === p.at && !v.jumped) return;
  if (to < p.at || v.jumped) { rewind(p, to); v.dx.fill(0); v.dy.fill(0); v.touched.fill(-1e9); v.jumped = false; }
  const changed = slide ? (i, was, from) => { if (from >= 0) v.dx[i] = from - i; else v.dy[i] = was - p.a[i]; } : undefined;
  let last = -1; advance(p, to, changed, (i, k) => { v.touched[i] = (p.at + 1) / rate; v.white[i] = k === SWAP || k === WRITE ? 1 : k === READ ? .3 : .15; last = i; });
  if (last >= 0) v.high = p.a[last] / Math.max(1, n - 1);
}
function lay(v) {
  const n = size, p = v.play, d = v.data, after = clock - v.time, sorted = v.log.sorted, part = Math.min(1, clock / Math.max(1e-6, v.time)), how = look(picture, Math.round(v.box.w * px), Math.round(v.box.h * px), px, n);
  const fade = Math.max(.018, Math.min(.16, .1 * n / rate)), soft = how.soft ?? 1; let placed = 0;
  if (how.threads) v.weave ??= weave(v.log);
  for (let i = 0; i < n; i++) {
    const age = clock - v.touched[i], due = v.log.settled[i], much = (p.a[i] + v.dy[i] + 1) / n;
    let heat = single ? (age < .5 / rate ? 1 : 0) : age < 0 ? 0 : Math.exp(-age / fade), white = v.white[i]; const crest = after - i / n * DRAW; if (after > 0) { heat *= Math.exp(-after * 8); if (sorted && crest > 0) { const c = .5 * Math.exp(-crest * 7); if (c > heat) { heat = c; white = .4; } } }
    if (due <= p.at) placed++; const [a, b, c] = how.at(i, v.dx[i], much, (v.log.end[i] + 1) / n, part);
    d.set([a, b, c, much, heat * soft * (white > .5 ? .95 : .75), white, due <= p.at ? (single ? 1 : Math.min(1, .25 + (clock - due / rate) / .18)) : 0], i * paint.size);
  }
  const tips = how.tip && sorted && after > 0 ? outline(how, Array.from(p.a, (x) => (x + 1) / n)) : null;
  const dim = 1 - (how.tip || how.threads ? .3 : 0) * Math.max(0, Math.min(1, after / .8)) * (sorted ? 1 : 0);
  paint.draw({ side: v.i, box: v.box, px, look: how, data: d, n, dim, colour: rgb(v.alg.colour), tips, age: after, long: DRAW, calm: still.matches || !playing, weave: how.threads ? v.weave : null, now: v.weave ? part * v.weave.columns : 0 });
  say(v.stats.comparisons, `${whole(p.comparisons)} comparisons`); say(v.stats.accesses, `${whole(p.accesses)} reads and writes`); say(v.stats.placed, !sorted && after >= 0 ? "gave up" : `${Math.floor(placed / n * 100)}% in place`); v.done = placed / n;
}
const say = (el, s) => { if (el.textContent !== s) el.textContent = s; };

function step(dt) {
  if (pressed) { pressed.t += dt; while (pressed.t > .35) { pressed.t -= 1 / (10 * speed); pressed.ran = true; next(); } }
  if (playing) { clock += dt * (clock < finish ? speed : 1); if (clock > finish + 60) clock -= 20 / .55; }      // the pulse goes on until something new starts; .55 is its beat in bars.js
  if (playing && tour && clock > finish + REST) return onward();
  const on = shown(), moving = on.some((v) => v.dx?.some((x) => x) || v.dy?.some((x) => x));
  if (!on[0].log || (!dirty && !playing && !moving)) return sound?.play(on.map(() => null), sound.now?.()); dirty = false;
  for (const v of on) {
    v.high = null; follow(v, playing || single); lay(v); const k = Math.exp(-dt * Math.max(14, rate * speed * .9)); for (const s of [v.dx, v.dy]) for (let i = 0; i < size; i++) if (s[i]) s[i] = Math.abs(s[i] * k) < .01 ? 0 : s[i] * k;
    if (playing && !v.found && clock >= v.time) { v.found = true; if (loud && v.log.sorted) sound?.arrive(v.i, on.length, DRAW, sound.now?.()); }
  }
  sound?.play(on.map((v) => (loud && (playing || single) && (clock < v.time || single) ? { high: v.high, done: single ? 0 : v.done } : null)), sound.now?.());
  const done = Math.min(1, clock / finish), label = playing && clock < finish ? "Pause" : clock >= finish ? "Play again" : "Play"; $("seek").value = done * 1000; $("seek").style.setProperty("--at", done * 100 + "%");
  if ($("play").ariaLabel !== label) { $("play").ariaLabel = label; $("play-icon").setAttribute("d", label === "Pause" ? "M6 4h4v16H6zM14 4h4v16h-4z" : label === "Play" ? "M7 4l13 8-13 8z" : "M12 5V1L6 6l6 5V7.5a5.5 5.5 0 1 1-5.5 5.5H4a8 8 0 1 0 8-8z"); }
}
let last = 0, skip = false; const frame = (t) => { if (playing && !tour && clock > finish + 2 && (skip = !skip)) return requestAnimationFrame(frame);      // the pulse alone needs only half the pictures, which spares the battery
  if (!globalThis.sorting.manual) step(Math.min(.05, (t - last) / 1000 || 0)); last = t; requestAnimationFrame(frame); };

// ---------- controls ----------
function toggle() { if (clock >= finish) begin(true); else playing = !playing; single = false; dirty = true; }
$("play").onclick = toggle;
function jump(t) { clock = t; for (const v of shown()) { v.jumped = true; v.found = clock >= v.time; } dirty = true; }
$("seek").addEventListener("input", (e) => { stopTour(); single = false; jump(e.target.value / 1000 * finish); playing = clock >= finish; });
// Step: a press takes one step, holding it goes on by itself, faster with the speed slider.
function next(back) {
  stopTour(); if (clock >= finish) { if (back) jump(finish - DRAW); else begin(false); } const all = Math.max(...shown().map((v) => v.log.total)), now = Math.min(all, Math.floor(clock * rate + 1e-6)), to = now + (back ? -1 : 1); playing = false; single = true; dirty = true;
  if (to > all) { pressed = null; single = false; playing = true; return; }
  if (back) jump(Math.max(0, to) / rate); else clock = to / rate;
}
let pressed = null, ran = false; $("step").onpointerdown = (e) => { if (!e.button) pressed = { t: 0 }; };
for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => { ran = !!pressed?.ran; pressed = null; });
$("step").onclick = () => { if (!ran) next(); ran = false; }; $("step").oncontextmenu = (e) => e.preventDefault();
const pace = () => { $("speed").value = Math.log2(speed); $("speed").style.setProperty("--at", (Math.log2(speed) + 4) / 7 * 100 + "%"); $("normal").textContent = +speed.toFixed(speed < 1 ? 2 : 1) + "×"; };
$("speed").oninput = (e) => { speed = 2 ** e.target.value; pace(); keep(); }; $("normal").onclick = () => { speed = 1; pace(); keep(); };

const LISTS = { shuffled: "In random order. Press again for another one", nearly: "Only a few numbers are out of place. Press again for another one", reversed: "From largest to smallest", few: "Many equal numbers, in random order. Press again for another one", best: "The list this algorithm likes most. In a race, each side gets its own", worst: "The list this algorithm likes least. In a race, each side gets its own" };
for (const [id, name] of ORDERS) { const b = Object.assign(document.createElement("button"), { textContent: name, title: LISTS[id] }); b.dataset.order = id; b.onclick = () => { seed = fresh(); setOrder(id); keep(); show(true); }; $("lists").append(b); }
function setOrder(id) { order = id; for (const b of $("lists").children) b.setAttribute("aria-pressed", b.dataset.order === id); for (const v of views) explain(v, !v.about.hidden); }
for (const n of SIZES) $("size").add(new Option(n + " numbers", n)); $("size").onchange = (e) => { size = +e.target.value; if (before) before = size; keep(); show(true); };
for (const [id, name] of LOOKS) $("look").add(new Option(name, id)); $("look").onchange = (e) => { setLook(e.target.value); keep(); mark(); };
function setLook(id) { picture = id; $("look").value = id; for (const v of views) { v.dx?.fill(0); v.dy?.fill(0); } dirty = true; }
function setRace(on) { race = on; $("race").setAttribute("aria-pressed", on); $("main").classList.toggle("race", on); $("views").replaceChildren(...shown().map((v) => v.el)); fit(); resize(); }
$("race").onclick = () => { stopTour(); setRace(!race); show(true); };

// Play all: every algorithm in turn on the same kind of list, like the video.
function stopTour() { tour = false; $("tour").setAttribute("aria-pressed", false); }
$("tour").onclick = () => { if (tour) return stopTour(); if (race) setRace(false); tour = true; $("tour").setAttribute("aria-pressed", true); choose(views[0], ALGORITHMS[0].id); show(true); };
function onward() { const i = ALGORITHMS.indexOf(views[0].alg) + 1; if (i >= ALGORITHMS.length) return stopTour(); choose(views[0], ALGORITHMS[i].id); show(true); }

// Browsers allow sound only after a click, tap or key, so it starts with the first one.
let ctx = null; const wake = () => { if (!loud || !window.AudioContext) return; if (!ctx) { ctx = new AudioContext(); sound = createSound(ctx); } if (ctx.state === "suspended") ctx.resume(); };
for (const e of ["pointerup", "keydown"]) addEventListener(e, wake);
document.addEventListener("visibilitychange", () => { if (ctx) document.hidden ? ctx.suspend() : loud && ctx.resume(); });
$("sound").setAttribute("aria-pressed", loud); $("sound").onclick = () => { loud = !loud; $("sound").setAttribute("aria-pressed", loud); if (loud) wake(); keep(); };
addEventListener("keydown", (e) => { if (e.ctrlKey || e.metaKey) return; const tag = document.activeElement?.tagName; if (e.key === " " && !/^(BUTTON|SELECT)$/.test(tag)) { e.preventDefault(); toggle(); } else if (/^Arrow(Left|Right)$/.test(e.key) && !/^(INPUT|SELECT)$/.test(tag)) next(e.key === "ArrowLeft"); else if (e.key === "Escape") for (const v of views) explain(v, false); });
// The outline that shows where the keyboard is appears only for someone moving around with Tab.
addEventListener("keydown", (e) => { if (e.key === "Tab") document.documentElement.classList.add("tab"); }, true); addEventListener("pointerdown", () => document.documentElement.classList.remove("tab"), true);
// The few words on how an algorithm works. Each stays open until its own button is pressed again, so a race can show both.
function explain(v, open) {
  v.about.hidden = !open; v.info.ariaExpanded = open; if (!open) return v.about.replaceChildren();
  const p = (className, textContent) => Object.assign(document.createElement("p"), { className, textContent }); v.about.replaceChildren(p("", v.alg.about), p("gives", v.alg.gives));
  if (order === "best" || order === "worst") v.about.append(p("case", `${order === "best" ? "Best" : "Worst"} case: ${v.alg[order]}`));
}

// ---------- the link: #algorithm-size-list-seed, or #first-vs-second-size-list-seed for a race, then the picture if it isn't bars ----------
function mark() { try { history.replaceState(null, "", `#${shown().map((v) => v.alg.id).join("-vs-")}-${size}-${order}-${seed}${picture === "bars" ? "" : "-" + picture}`); } catch {} }
function read() {
  const [, algs, n, list, number, shape = "bars"] = location.hash.match(/^#([a-z-]+)-(\d+)-([a-z]+)-(\d+)(?:-([a-z]+))?$/) ?? [], ids = algs?.split("-vs-") ?? []; if (!ids.length || ids.length > 2 || !ids.every((i) => ALGORITHMS.some((a) => a.id === i)) || !SIZES.includes(+n) || !ORDERS.some(([o]) => o === list)) return false;
  before = 0; ids.forEach((id, i) => { views[i].alg = find(id); views[i].pick.value = id; }); setRace(ids.length > 1); if (before && +n !== 5) before = +n; size = +n; $("size").value = size; seed = +number % 4294967296; setOrder(list); setLook(LOOKS.some(([l]) => l === shape) ? shape : "bars"); return true;
}
addEventListener("hashchange", () => { stopTour(); if (read()) show(true); });
$("link").hidden = window.top !== window;        // inside another page the address isn't ours to copy
$("link").onclick = async () => { mark(); try { await navigator.clipboard.writeText(location.href); $("link").textContent = "Copied"; } catch { $("link").textContent = "It's in the address bar"; } clearTimeout($("link").t); $("link").t = setTimeout(() => ($("link").textContent = "Copy link"), 1600); };

// ---------- the picture ----------
function resize() {
  const o = canvas.getBoundingClientRect(); px = Math.min(devicePixelRatio || 1, 2); const w = Math.round(o.width * px), h = Math.round(o.height * px); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  for (const v of shown()) { const r = v.area.getBoundingClientRect(); v.box = { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; } dirty = true;
}
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); $("wait").hidden = false; $("wait").textContent = "The graphics stopped. Reload the page to go on."; });
// For the tools that test, film and take pictures: manual stops the page's own clock, and step moves it by hand.
globalThis.sorting = { manual: false, step, jump: (f) => { single = false; jump(f * finish); }, sing(s) { sound = s; loud = true; }, createSound, get state() { return { race, tour, order, size, seed, picture, speed, clock, finish, rate, playing, views: shown().map((v) => ({ alg: v.alg.id, at: v.play.at, total: v.log.total, a: [...v.play.a], comparisons: v.play.comparisons, sorted: v.log.sorted, box: v.box, time: v.time })) }; } };
if (paint) { if (!read()) { setRace(false); setOrder(order); setLook(picture); } pace(); const sizes = new ResizeObserver(resize); sizes.observe($("views")); for (const v of views) sizes.observe(v.area); show(!still.matches); requestAnimationFrame(frame); }
else { $("wait").hidden = false; $("wait").textContent = "This browser has no WebGL 2, which the picture needs."; }
