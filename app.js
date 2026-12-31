import { ALGORITHMS, READ, SWAP, WRITE, record, outside, measure, player, advance, rewind } from "./sorts.js";
import { ORDERS, makeList, twoDigits } from "./lists.js";
import { LOOKS, look, outline, weave } from "./looks.js";
import { createPicture } from "./picture.js";
import { createSound } from "./sound.js";

const SIZES = [5, 8, 16, 32, 64, 128, 256, 512, 1024], LESSONS = [4, 8, 12, 16], READING = 2.4;      // LESSONS: how many numbers explain mode offers. READING: seconds for each of its sentences
const DRAW = 1.1, REST = 1.6;       // DRAW: seconds the line takes to run over the finished picture. REST: seconds before "Play all" goes on
const $ = (id) => document.getElementById(id), canvas = $("picture"), still = matchMedia("(prefers-reduced-motion: reduce)");
const kept = (() => { try { return JSON.parse(localStorage.getItem("sorting-visualizer")) ?? {}; } catch { return {}; } })();
const keep = () => { try { localStorage.setItem("sorting-visualizer", JSON.stringify({ algs: views.map((v) => v.alg.id), size: big, little, teach, order, picture, speed, loud, auto })); } catch {} };
const whole = (n) => Math.round(n).toLocaleString("en"), rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), find = (id, or) => ALGORITHMS.find((a) => a.id === id) ?? ALGORITHMS.find((a) => a.id === or);
// 0.23 µs, 4.1 µs, 38 µs, 1.2 ms: two digits, as the last ones differ from one measurement to the next anyway.
const short = (ms) => { const [x, unit] = ms < .9995 ? [ms * 1000, "µs"] : [ms, "ms"]; return `${x >= 10 ? Math.round(+x.toPrecision(2)) : +x.toPrecision(2)} ${unit}`; };
const fresh = () => 1 + Math.floor(Math.random() * 1e6);

const paint = createPicture(canvas);
let order = ORDERS.some(([o]) => o === kept.order) ? kept.order : "shuffled", big = SIZES.includes(kept.size) ? kept.size : innerWidth < 700 ? 128 : 256, little = LESSONS.includes(kept.little) ? kept.little : 8, size = big, seed = fresh(), picture = LOOKS.some(([l]) => l === kept.picture) ? kept.picture : "bars";      // size: how many numbers there are now. big and little: the choice outside and inside explain mode, as Bogosort gets a size of its own
let race = false, tour = false, teach = kept.teach === true, listing = false, speed = kept.speed >= 1 / 16 && kept.speed <= 8 ? kept.speed : 1, sound = null, loud = kept.loud !== false;
let auto = kept.auto === true;      // Auto-run: a change starts the new sort by itself. Without it, only Play does
let clock = 0, rate = 1, finish = 1, playing = false, single = false, px = 1, dirty = true;      // rate: steps per second, the same for both sides of a race. single: the last move was one step, so only that step glows

// ---------- the one or two lists, each with its own algorithm ----------
const views = ["quick", "merge"].map((d, i) => {
  const el = document.createElement("section"); el.className = "view";
  el.innerHTML = `<header><div class="pick"><select aria-label="Algorithm"></select><button class="info" aria-label="How it works" aria-expanded="false"><i>i</i></button></div><div class="stats"><span class="comparisons" title="Every time it asks which of two numbers is larger"></span><span class="accesses" title="Every time it reads or writes a number in the list"></span><span class="placed" title="Numbers that have reached their final place"></span><div class="perf"><div class="more"><span class="real" title="How long this computer really needs to sort this list, without the pictures. Measured just now. A µs is a millionth of a second"></span><span class="memory" title="Numbers it keeps outside the list right now, and the most it ever needs for this list"></span><span class="deep" title="How many times it has called itself without being done yet, at most. Every open call takes a little memory too"></span></div><button aria-expanded="false">Performance</button></div></div><div class="about" role="status" hidden></div></header><div class="body"><div class="area"><canvas></canvas></div><div class="lesson" hidden><p class="told" role="status"></p><div class="code"></div><ol class="steps" hidden></ol></div></div>`;
  const v = { i, el, alg: find(kept.algs?.[i], d), pick: el.querySelector("select"), info: el.querySelector(".info"), about: el.querySelector(".about"), perf: el.querySelector(".perf"), area: el.querySelector(".area"), words: el.querySelector("canvas"), lesson: el.querySelector(".lesson"), told: el.querySelector(".told"), code: el.querySelector(".code"), steps: el.querySelector(".steps"), stats: Object.fromEntries([...el.querySelectorAll(".stats span")].map((s) => [s.className, s])), box: { x: 0, y: 0, w: 1, h: 1 }, log: null, time: 1, found: false, high: null };
  for (const a of ALGORITHMS) v.pick.add(new Option(a.name, a.id)); v.pick.value = v.alg.id;
  v.pick.onchange = () => { stopTour(); choose(v, v.pick.value); keep(); change(); }; v.info.onclick = () => explain(v, v.about.hidden); v.area.onclick = () => { if (!woke) toggle(); woke = false; };
  for (const e of ["wheel", "touchmove"]) v.steps.addEventListener(e, () => (v.hands = performance.now()), { passive: true });
  v.steps.onclick = (e) => { const li = e.target.closest("li"); if (!li) return; stopTour(); jump(([...v.steps.children].indexOf(li) + 1) / rate); playing = false; single = true; }; return v;
});
const shown = () => (race ? views : views.slice(0, 1));

function choose(v, id) { v.alg = find(id); v.pick.value = v.alg.id; fit(); explain(v, !v.about.hidden); }
// Bogosort on its own gets five numbers, or four in explain mode, as it would hardly ever finish with more.
function fit() { setSize(!race && views[0].alg.few ? (teach ? 4 : 5) : teach ? little : big); }
function setSize(n) { const all = teach ? LESSONS : SIZES; if (+$("size").options[0]?.value !== all[0]) $("size").replaceChildren(...all.map((n) => new Option(n + " numbers", n))); size = n; $("size").value = n; }

// How long a sort of so many steps should take on the screen.
const lasts = (n) => 5 + 9 * Math.min(1.6, Math.sqrt(n / 5e4));
function show(play) {
  const on = shown(), list = (v) => { const l = makeList(order, size, seed, v.alg, teach); return teach ? twoDigits(l, seed) : l; };
  for (const v of on) if (!v.alg.few || !race) v.log = record(v.alg, list(v), seed, v.alg.few ? 3000 : undefined, teach);
  // In a race Bogosort goes on a little longer than the other one, and then it has to give up.
  if (race) for (const v of on) if (v.alg.few) { const other = views[1 - v.i]; v.log = record(v.alg, list(v), seed + v.i, other.alg.few ? 3000 : Math.max(200, Math.ceil(other.log.total * 1.3)), teach); }
  for (const v of on) say(v.stats.real, v.log.sorted ? `takes ${short(measure(v.alg, v.log.start, race && v.alg.few ? seed + v.i : seed, teach).ms)}` : ""), say(v.stats.deep, v.log.deepest ? `recursion ${whole(v.log.deepest)} deep` : "no recursion");
  const all = Math.max(1, ...on.map((v) => v.log.total)); rate = teach ? 1 / READING : Math.min(all / lasts(all), size < 64 ? size * 12 : Infinity);      // with few numbers the steps stay slow enough to follow
  for (const v of on) { v.line = null; v.time = (v.log.total + (teach ? 1 : 0)) / rate; v.tall = teach ? (x) => x / 100 : (x) => (x + 1) / size; v.part = 0; v.told.textContent = ""; v.code.replaceChildren(...(teach ? v.alg.code.map((l) => { const p = Object.assign(document.createElement("p"), { textContent: l.trim() }); p.style.setProperty("--in", l.search(/\S/)); return p; }) : [])); v.play = player(v.log); v.touched = new Float32Array(size).fill(-1e9); v.white = new Float32Array(size); v.dx = new Float32Array(size); v.dy = new Float32Array(size); v.data = new Float32Array(size * paint.size); v.weave = null; v.high = null; v.el.style.setProperty("--c", v.alg.colour); }
  for (const v of on) listed(v);
  finish = Math.max(...on.map((v) => v.time)) + DRAW; begin(play); mark();
}
// After a change the new list waits for Play, or starts by itself with Auto-run. "Play all" goes on.
function change() { greet(false); show(auto || tour); }
function begin(play) { single = false; playing = play; clock = 0; for (const v of shown()) v.found = false; dirty = true; }

// ---------- one moment ----------
const at = (v, t = clock) => Math.min(v.log.total, Math.floor(t * rate + 1e-6));
// Brings the numbers of a side to the present step. glide: moved numbers slide to their new place, if there is time to see it.
function follow(v, glide) {
  const p = v.play, to = at(v), n = size, slide = glide && !v.jumped && !still.matches && rate * speed < 40; if (to === p.at && !v.jumped) return;
  if (to < p.at || v.jumped) { rewind(p, to); v.dx.fill(0); v.dy.fill(0); v.touched.fill(-1e9); v.part = to / Math.max(1, v.log.total); v.jumped = false; }
  const changed = slide ? (i, was, from) => { if (from >= 0) v.dx[i] = from - i; else v.dy[i] = was - p.a[i]; } : undefined;
  let last = -1; advance(p, to, changed, (i, k) => { v.touched[i] = (p.at + 1) / rate; v.white[i] = k === SWAP || k === WRITE ? 1 : k === READ ? .3 : .15; last = i; });
  if (last >= 0) v.high = teach ? (p.a[last] - 10) / 89 : p.a[last] / Math.max(1, n - 1);
}
function lay(v) {
  const n = size, p = v.play, d = v.data, after = clock - v.time, sorted = v.log.sorted, part = teach ? v.part : Math.min(1, clock / Math.max(1e-6, v.time)), how = look(picture, Math.round(v.box.w * px), Math.round(v.box.h * px), px, n, teach);
  const note = teach && after <= 0 ? v.log.notes[p.at - 1] : null, held = single || teach;      // held: the last step keeps glowing until the next one
  const fade = Math.max(.018, Math.min(.16, .1 * n / rate)); let placed = 0;
  if (how.threads) v.weave ??= weave(v.log, v.tall);
  for (let i = 0; i < n; i++) {
    const age = clock - v.touched[i], due = v.log.settled[i], much = v.tall(p.a[i] + v.dy[i]);
    let heat = held ? (age < .5 / rate || (teach && age < .99 / rate) ? 1 : 0) : age < 0 ? 0 : Math.exp(-age / fade), white = v.white[i]; const crest = after - i / n * DRAW; if (after > 0) { heat *= Math.exp(-after * 8); if (sorted && crest > 0) { const c = .5 * Math.exp(-crest * 7); if (c > heat) { heat = c; white = .4; } } }
    if (due <= p.at) placed++; else if (note?.span && !heat && (i < note.span[0] || i >= note.span[1])) heat = -.5; const [a, b, c] = how.at(i, v.dx[i], much, part);
    d.set([a, b, c, much, heat * (heat < 0 ? 1 : white > .5 ? .95 : .75), white, due <= p.at && clock ? (single ? 1 : Math.min(1, .25 + (clock - due / rate) / .18)) : 0], i * paint.size);
  }
  const tips = how.tip && sorted && after > 0 ? outline(how, Array.from(p.a, v.tall)) : null;
  const dim = 1 - (how.tip || how.threads ? .3 : 0) * Math.max(0, Math.min(1, after / .8)) * (sorted ? 1 : 0);
  paint.draw({ side: v.i, box: v.box, px, look: how, data: d, n, dim, colour: rgb(v.alg.colour), tips, age: after, long: DRAW, calm: still.matches || !playing, weave: how.threads ? v.weave : null, now: v.weave ? part * v.weave.columns : 0 });
  say(v.stats.comparisons, `${whole(p.comparisons)} comparisons`); say(v.stats.accesses, `${whole(p.accesses)} reads and writes`); say(v.stats.placed, !sorted && after >= 0 ? "gave up" : `${Math.floor(placed / n * 100)}% in place`); const most = whole(v.log.most); say(v.stats.memory, v.log.most ? `extra memory ${whole(outside(v.log, p.at)).padStart(most.length, "\u2007")} of ${most}` : "no extra memory"); v.done = placed / n; if (teach) teachIn(v, how, note, after);
}
// The list of all steps, which takes the place of the sentence. It follows the sort, unless someone has just scrolled it by hand.
function listed(v) {
  const on = teach && listing; v.steps.hidden = !on; v.el.classList.toggle("all", on); v.line = null; dirty = true;
  v.steps.replaceChildren(...(on ? v.log.notes.map((n) => Object.assign(document.createElement("li"), { textContent: n.text })) : [])); v.steps.scrollTop = 0; v.hands = -1e9;
}
function point(v) {
  const li = v.steps.children[v.play.at - 1] ?? null; if (li === v.line) return; v.line?.classList.remove("now"); v.line = li; li?.classList.add("now"); if (performance.now() - v.hands < 4000) return;
  v.steps.scrollTop = li ? li.offsetTop - (v.steps.clientHeight - li.offsetHeight) / 2 : 0;
}
// Explain mode: the numbers and names in the picture, the sentence, and the line of the algorithm that is lit up.
function teachIn(v, how, note, after) {
  const g = v.words.getContext("2d"), p = v.play, n = size, k = px * (v.box.w < 420 ? 13 : 15), names = new Map(), rows = [[], []]; g.clearRect(0, 0, v.words.width, v.words.height); g.textBaseline = "middle"; g.textAlign = how.beside ? "left" : "center";
  for (const [i, name] of note?.marks ?? []) if (i >= 0 && i < n) names.set(i, names.has(i) ? `${names.get(i)}, ${name}` : name);
  for (let i = 0; i < n; i++) {
    const [x, y] = how.word(i, v.dx[i], v.tall(p.a[i] + v.dy[i]), v.part), on = clock - v.touched[i] < .99 / rate && after <= 0, name = names.get(i), out = !on && note?.span && (i < note.span[0] || i >= note.span[1]);
    g.font = `600 ${k}px Overpass, system-ui, sans-serif`; g.fillStyle = on ? "#fff" : out ? "#6d7179" : "#c6c9cf"; g.fillText(p.a[i], x, y); if (!name) continue;
    g.font = `${k * .87}px Overpass, system-ui, sans-serif`; g.fillStyle = v.alg.colour; const half = g.measureText(name).width / 2;
    if (how.beside) g.fillText(name, x + k * 1.5, y); else if (!how.under) g.fillText(name, x, y + k);
    else { const [a, b] = how.under(i), mid = Math.max(half + 2 * px, Math.min(v.words.width - half - 2 * px, a)), row = rows[0].some(([l, r]) => mid - half < r + 5 * px && l < mid + half + 5 * px) ? 1 : 0; rows[row].push([mid - half, mid + half]); g.fillText(name, mid, b + row * k); }
  }
  say(v.told, after > 0 ? (v.log.sorted ? `Sorted, after ${whole(p.comparisons)} comparisons and ${whole(p.accesses)} reads and writes.` : "It gave up. That's Bogosort.") : p.at ? note.text : v.alg.about);
  [...v.code.children].forEach((e, i) => e.classList.toggle("now", i === note?.line)); if (!v.steps.hidden) point(v);
}
const say = (el, s) => { if (el.textContent !== s) el.textContent = s; };

function step(dt) {
  if (pressed) { pressed.t += dt; while (pressed.t > .35) { pressed.t -= 1 / (10 * speed); pressed.ran = true; next(); } }
  if (playing) { clock += dt * (clock < finish ? speed : 1); if (clock > finish + 60) clock -= 20 / .55; }      // the pulse goes on until something new starts; .55 is its beat in bars.js
  if (!started && (playing || clock)) { started = true; greet(false); }
  if (playing && tour && clock > finish + REST) return onward();
  const on = shown(), moving = on.some((v) => v.dx?.some((x) => x) || v.dy?.some((x) => x) || (teach && v.log && v.part !== v.play.at / Math.max(1, v.log.total)));
  if (!on[0].log || (!dirty && !playing && !moving)) return sound?.play(on.map(() => null), sound.now?.()); dirty = false;
  for (const v of on) {
    v.high = null; follow(v, playing || single); lay(v); const k = Math.exp(-dt * (teach ? 7 : Math.max(14, rate * speed * .9))), goal = v.play.at / Math.max(1, v.log.total); v.part = still.matches || Math.abs(goal - v.part) < 1e-4 ? goal : goal + (v.part - goal) * k; for (const s of [v.dx, v.dy]) for (let i = 0; i < size; i++) if (s[i]) s[i] = Math.abs(s[i] * k) < .01 ? 0 : s[i] * k;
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
$("play").onclick = toggle; $("auto").setAttribute("aria-pressed", auto); $("auto").onclick = () => { auto = !auto; $("auto").setAttribute("aria-pressed", auto); keep(); if (auto && (!playing || clock >= finish)) toggle(); };      // on, it starts the sort too. Off, whatever plays goes on
// Nothing runs until the visitor starts it. On a first visit a small window says what this is, and it goes away with the first thing that moves the sort.
// The browser remembers that it was closed, so it doesn't come back by itself. The Info button opens it again, and then it leaves the sort alone.
const welcome = $("welcome"), CLOSED = "sorting-visualizer-welcome"; let started = false;
function greet(open) {
  if (!open && !welcome.hidden) try { localStorage.setItem(CLOSED, "yes"); } catch {}
  welcome.hidden = !open; $("intro").setAttribute("aria-pressed", open); $("start").textContent = started ? "Close" : "Start"; if (open) $("start").focus({ preventScroll: true });
}
const newcomer = () => { try { return !localStorage.getItem(CLOSED); } catch { return true; } };
$("intro").onclick = () => greet(welcome.hidden); $("start").onclick = () => { const go = !started; greet(false); if (go && !playing) toggle(); };
function jump(t) { clock = t; for (const v of shown()) { v.jumped = true; v.found = clock >= v.time; } dirty = true; }
$("seek").addEventListener("input", (e) => { stopTour(); single = false; jump(e.target.value / 1000 * finish); playing = clock >= finish; });
$("seek").addEventListener("change", () => { if (auto) playing = true; });      // with Auto-run it plays on from there, but only once the bar is let go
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

const LISTS = { shuffled: "In random order", nearly: "Only a few numbers are out of place", reversed: "From largest to smallest", few: "Many equal numbers, in random order", best: "The list this algorithm likes most. In a race, each side gets its own", worst: "The list this algorithm likes least. In a race, each side gets its own" };
for (const [id, name] of ORDERS) { const o = new Option(name, id); o.title = LISTS[id]; $("list").add(o); }
$("list").onchange = (e) => { setOrder(e.target.value); another(); keep(); }; $("again").onclick = () => another();
function another() { seed = fresh(); change(); }
function setOrder(id) { order = id; $("list").value = id; $("list").title = LISTS[id]; for (const v of views) explain(v, !v.about.hidden); }
$("size").onchange = (e) => { size = +e.target.value; if (teach) little = size; else big = size; keep(); change(); };
for (const [id, name] of LOOKS) $("look").add(new Option(name, id)); $("look").onchange = (e) => { setLook(e.target.value); keep(); mark(); };
function setLook(id) { picture = id; $("look").value = id; for (const v of views) { v.dx?.fill(0); v.dy?.fill(0); } dirty = true; }
function setRace(on) { race = on; $("race").setAttribute("aria-pressed", on); $("main").classList.toggle("race", on); $("views").replaceChildren(...shown().map((v) => v.el), welcome); fit(); resize(); }
// Explain mode: few numbers, one sentence for every step, and the algorithm in a few lines.
function setTeach(on) { teach = on; $("explain").setAttribute("aria-pressed", on); $("every").hidden = !on; for (const v of views) v.lesson.hidden = !on; $("main").classList.toggle("teach", on); fit(); resize(); }
$("every").onclick = () => { listing = !listing; $("every").setAttribute("aria-pressed", listing); shown().forEach(listed); };
$("explain").onclick = () => { stopTour(); setTeach(!teach); keep(); change(); };
$("race").onclick = () => { stopTour(); setRace(!race); change(); };

// Play all: every algorithm in turn on the same kind of list, like the video.
function stopTour() { tour = false; $("tour").setAttribute("aria-pressed", false); }
$("tour").onclick = () => { if (tour) return stopTour(); if (race) setRace(false); tour = true; $("tour").setAttribute("aria-pressed", true); choose(views[0], ALGORITHMS[0].id); show(true); };
function onward() { const i = ALGORITHMS.indexOf(views[0].alg) + 1; if (i >= ALGORITHMS.length) return stopTour(); choose(views[0], ALGORITHMS[i].id); show(true); }

// Browsers allow sound only after a click, tap or key, so it starts with the first one.
let ctx = null; const wake = () => { if (!loud || !window.AudioContext) return; if (!ctx) { ctx = new AudioContext(); sound = createSound(ctx); } if (ctx.state === "suspended") ctx.resume(); };
for (const e of ["pointerup", "keydown"]) addEventListener(e, wake);
document.addEventListener("visibilitychange", () => { if (ctx) document.hidden ? ctx.suspend() : loud && ctx.resume(); });
$("sound").setAttribute("aria-pressed", loud); $("sound").onclick = () => { loud = !loud; $("sound").setAttribute("aria-pressed", loud); if (loud) wake(); keep(); };
addEventListener("keydown", (e) => { if (e.ctrlKey || e.metaKey) return; const tag = document.activeElement?.tagName; if (/^Arrow(Left|Right)$/.test(e.key) && !/^(INPUT|SELECT)$/.test(tag)) next(e.key === "ArrowLeft"); else if (e.key === "Escape") { greet(false); for (const v of views) explain(v, false); } });
// Space plays and pauses, whatever was clicked last. A browser would press that button again, some when the key goes down and some when it comes up. Enter still presses it, and in the welcome window space does too.
for (const kind of ["keydown", "keyup"]) addEventListener(kind, (e) => { if (e.key !== " " || e.ctrlKey || e.metaKey || e.altKey || document.activeElement === $("start")) return; e.preventDefault(); if (kind === "keydown" && !e.repeat) toggle(); }, true);
// The outline that shows where the keyboard is appears only for someone moving around with Tab.
addEventListener("keydown", (e) => { if (e.key === "Tab") document.documentElement.classList.add("tab"); }, true); addEventListener("pointerdown", () => document.documentElement.classList.remove("tab"), true);
// The few words on how an algorithm works. Each stays open until its own button is pressed again, so a race can show both.
function explain(v, open) {
  v.about.hidden = !open; v.info.ariaExpanded = open; if (!open) return v.about.replaceChildren();
  const p = (className, textContent) => Object.assign(document.createElement("p"), { className, textContent }); v.about.replaceChildren(p("", v.alg.about), p("use", `Good for ${v.alg.use}`), p("gives", v.alg.gives));
  if (order === "best" || order === "worst") v.about.append(p("case", `${order === "best" ? "Best" : "Worst"} case: ${v.alg[order]}`));
}

// ---------- the link: #algorithm-size-list-seed, or #first-vs-second-size-list-seed for a race, then the picture if it isn't bars, then explain ----------
function mark() { try { history.replaceState(null, "", `#${shown().map((v) => v.alg.id).join("-vs-")}-${size}-${order}-${seed}${picture === "bars" ? "" : "-" + picture}${teach ? "-explain" : ""}`); } catch {} }
function read() {
  const [, algs, n, list, number, shape = "bars", lesson] = location.hash.match(/^#([a-z-]+)-(\d+)-([a-z]+)-(\d+)(?:-(?!explain)([a-z]+))?(-explain)?$/) ?? [], ids = algs?.split("-vs-") ?? []; if (!ids.length || ids.length > 2 || !ids.every((i) => ALGORITHMS.some((a) => a.id === i)) || !(lesson ? LESSONS : SIZES).includes(+n) || !ORDERS.some(([o]) => o === list)) return false;
  ids.forEach((id, i) => { views[i].alg = find(id); views[i].pick.value = id; }); setRace(ids.length > 1); setTeach(!!lesson); if (size !== +n) { if (lesson) little = +n; else big = +n; setSize(+n); } seed = +number % 4294967296; setOrder(list); setLook(LOOKS.some(([l]) => l === shape) ? shape : "bars"); return true;
}
addEventListener("hashchange", () => { stopTour(); if (read()) change(); });
$("link").hidden = window.top !== window; $($("link").hidden ? "sound" : "link").classList.add("group");        // inside another page the address isn't ours to copy
$("link").onclick = async () => { mark(); try { await navigator.clipboard.writeText(location.href); $("link").textContent = "Copied"; } catch { $("link").textContent = "It's in the address bar"; } clearTimeout($("link").t); $("link").t = setTimeout(() => ($("link").textContent = "Copy link"), 1600); };

// ---------- the menus ----------
// The time and the memory wait behind one word: a look when the mouse is over it, a click keeps them in the bar.
for (const { perf } of views) perf.lastChild.onclick = () => { const on = !perf.matches(".pinned,.open"); perf.classList.remove("pinned", "open"); if (on) perf.classList.add(innerWidth >= 1200 && !race ? "pinned" : "open"); perf.lastChild.ariaExpanded = on; };
const small = matchMedia("(max-width:430px)"), name = () => { $("auto").textContent = small.matches ? "Auto" : "Auto-run"; $("again").textContent = small.matches ? "New" : "New list"; }; small.onchange = name; name();
// They step aside while a sort plays and nobody touches anything. The first tap only brings them back.
let quiet = 0, mouse = true, woke = false;      // quiet: half seconds without a touch. mouse: false after a tap, as a phone counts as still pointing there. woke: this tap only brought the menus back, or closed a window
function busy(e) { if (e.pointerType) mouse = e.pointerType === "mouse"; woke = e.type === "pointerdown" && $("main").classList.contains("idle"); quiet = 0; $("main").classList.remove("idle"); }
addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") busy(e); }); for (const e of ["pointerdown", "keydown"]) addEventListener(e, busy, true);
addEventListener("pointerdown", (e) => { for (const { perf } of views) if (perf.classList.contains("open") && !perf.contains(e.target)) { perf.classList.remove("open"); perf.lastChild.ariaExpanded = false; if (e.target.closest(".area")) woke = true; } });
for (const e of ["mousedown", "click"]) addEventListener(e, (x) => { if (woke && x.target.closest("header,footer")) { x.preventDefault(); x.stopPropagation(); if (e === "click") woke = false; } }, true);      // nobody means to press a button they can't see
setInterval(() => {
  const away = playing && !globalThis.sorting.manual && clock <= finish && welcome.hidden && !$("main").querySelector((mouse ? "footer:hover,header:hover," : "") + "select:focus,.perf.open,.about:not([hidden])"); quiet = away ? quiet + 1 : 0; $("main").classList.toggle("idle", quiet >= 6);
}, 500);

// ---------- the picture ----------
function resize() {
  const o = canvas.getBoundingClientRect(); px = Math.min(devicePixelRatio || 1, 2); const w = Math.round(o.width * px), h = Math.round(o.height * px); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  for (const v of shown()) { const r = v.area.getBoundingClientRect(); v.box = { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; v.words.width = teach ? Math.round(r.width * px) : 0; v.words.height = teach ? Math.round(r.height * px) : 0; } dirty = true;
}
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); $("wait").hidden = false; $("wait").textContent = "The graphics stopped. Reload the page to go on."; });
// Browsers may show a copy of the page that is up to ten minutes old. So it asks for the newest one, and if the stamps in it differ, it loads itself again. Once per version, so it can't go round in circles.
const stamps = (html) => (html.match(/\w+\.(js|css)\?v=\w+/g) ?? []).join(), here = stamps([...document.querySelectorAll("script,link")].map((e) => e.outerHTML).join());
if (here) fetch(location.href, { cache: "no-cache" }).then((r) => (r.ok ? r.text() : "")).then((html) => { const newest = stamps(html), tried = sessionStorage.getItem("sorting-visualizer-tried") ?? ""; if (newest && newest !== here && !tried.includes(newest)) { sessionStorage.setItem("sorting-visualizer-tried", tried + newest + " "); location.reload(); } }).catch(() => {});
// For the tools that test, film and take pictures: manual stops the page's own clock, and step moves it by hand.
globalThis.sorting = { manual: false, step, jump: (f) => { single = false; jump(f * finish); }, sing(s) { sound = s; loud = true; }, createSound, get state() { return { race, tour, teach, order, size, seed, picture, speed, clock, finish, rate, playing, views: shown().map((v) => ({ alg: v.alg.id, at: v.play.at, total: v.log.total, told: v.told.textContent, a: [...v.play.a], comparisons: v.play.comparisons, sorted: v.log.sorted, box: v.box, time: v.time })) }; } };
if (paint) { if (!read()) { setRace(false); setTeach(teach); setOrder(order); setLook(picture); } pace(); const sizes = new ResizeObserver(() => { resize(); if (!globalThis.sorting.manual) step(0); }); sizes.observe($("views")); for (const v of views) sizes.observe(v.area); document.fonts?.ready.then(() => (dirty = true)); show(false); if (newcomer()) greet(true); requestAnimationFrame(frame); }
else { $("wait").hidden = false; $("wait").textContent = "This browser has no WebGL 2, which the picture needs."; }
