// The different pictures of the same sort. Each one says where a number goes:
//   shape     what is drawn for every number: BOX, DOT or WEDGE
//   at(i, slide, v, want)   its place, in real pixels: i is its place in the list, slide how far it still has to slide there,
//                           v how large it is (0 to 1) and want how large the number is that belongs there
//   tip(i, v)               where the line passes once the list is sorted
import { player, advance } from "./sorts.js";
export const BOX = 0, DOT = 1, WEDGE = 2;
export const LOOKS = [["bars", "Bars"], ["dots", "Dots"], ["shades", "Shades"], ["spiral", "Spiral"], ["ring", "Ring"], ["threads", "Threads"]];

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
// Columns from left to right, with bars of whole pixels where they are thin, so that they are equally wide.
function columns(w, px, n) {
  const room = w - 2 * Math.round(Math.min(20 * px, w * .03)); let pitch = room / n; if (pitch >= 1 && pitch < 14) { const even = Math.floor(pitch); if (even * n > room * .84) pitch = even; }
  return { pitch, left: Math.round((w - pitch * n) / 2), gap: pitch < 3 ? 0 : pitch < 7 ? 1 : Math.round(pitch * .16) };
}
const above = (h, px) => h - Math.round(Math.max(26 * px, h * .07));      // the tallest number leaves some room at the top

const make = {
  bars(w, h, px, n) {
    const { pitch, left, gap } = columns(w, px, n), tall = above(h, px), home = (i) => left + Math.round(i * pitch), wide = (i) => Math.max(1, home(i + 1) - home(i) - gap), high = (v) => Math.max(3 * px, v * tall);
    return { shape: BOX, tone: 0, at: (i, slide, v) => [home(i) + slide * pitch, wide(i), high(v)], tip: (i, v) => [home(i) + wide(i) / 2, h - high(v)] };
  },
  dots(w, h, px, n) {
    const { pitch, left } = columns(w, px, n), size = clamp(pitch * .5, 1.9 * px, 9 * px), tall = above(h, px) - 2 * size, x = (i) => left + (i + .5) * pitch, y = (v) => h - size * 1.6 - v * tall;
    return { shape: DOT, tone: 2, at: (i, slide, v) => [x(i + slide), y(v), size], tip: (i, v) => [x(i), y(v)] };
  },
  // No heights: a number is only darker or brighter.
  shades(w, h, px, n) { const { pitch, left } = columns(w, px, n), home = (i) => left + Math.round(i * pitch), high = Math.round(h * .86); return { shape: BOX, tone: 1, soft: .55, lift: Math.round(h * .07), at: (i, slide) => [home(i) + slide * pitch, home(i + 1) - home(i), high], tip: null }; },
  spiral(w, h, px, n) {
    const most = Math.min(w, h) * .46, inner = most * .1, turn = (i) => (i + .5) / n * 2 * Math.PI - Math.PI / 2, far = (v) => inner + v * (most - inner), mid = [w / 2, h / 2];
    return { shape: WEDGE, tone: 0, curved: true, mid, inner, at: (i, slide, v) => [turn(i + slide), Math.PI / n, far(v)], tip: (i, v) => [mid[0] + Math.cos(turn(i)) * far(v), mid[1] + Math.sin(turn(i)) * far(v)] };
  },
  // The further a number is from the one that belongs in its place, the closer it is to the middle.
  ring(w, h, px, n) {
    const most = Math.min(w, h) * .44, size = clamp(most * 2 * Math.PI / n * .36, 1.7 * px, 9 * px), turn = (i) => (i + .5) / n * 2 * Math.PI - Math.PI / 2, place = (i, r) => [w / 2 + Math.cos(turn(i)) * r, h / 2 + Math.sin(turn(i)) * r];
    return { shape: DOT, tone: 2, curved: true, closed: true, at: (i, slide, v, want) => [...place(i + slide, most * (1 - .96 * Math.abs(v - want))), size], tip: (i) => place(i, most) };
  },
  // Time runs from left to right. The dots are the list as it is now, the threads are where every number has been.
  threads(w, h, px, n) {
    const edge = Math.round(Math.min(20 * px, w * .03)), size = clamp(h * .9 / n * .36, 1.2 * px, 6 * px), tall = h * .9, y = (i) => h * .95 - (i + .5) / n * tall, x = (part) => edge + size + part * (w - 2 * (edge + size));
    return { shape: DOT, tone: 2, threads: true, x, y, wide: x(1) - x(0), step: tall / n, at: (i, slide, v, want, part) => [x(part), y(i + slide), size], tip: null };
  },
};
export const look = (id, ...args) => make[id](...args);

// Where the finished line goes: a point for every number, and more in between on a curve, so that it is round with few numbers too.
export function outline(how, values) {
  const n = values.length, more = how.curved ? Math.max(1, Math.ceil(96 / n)) : 1, out = [], last = how.closed ? n : n - 1;
  for (let k = 0; k <= last * more; k++) { const i = Math.floor(k / more), part = k / more - i, v = values[i % n]; out.push(...how.tip(i + part, v + ((values[(i + 1) % n] ?? v) - v) * part)); } return new Float32Array(out);
}

// The way of every number through the sort, as pieces of line: from and to (time, place), how large it is, and when it is home for good.
// Time is counted in columns, as there are far more steps than there is room for.
export function weave(log) {
  const n = log.n, C = Math.max(1, Math.min(log.total, n > 512 ? 200 : n > 128 ? 260 : 320)), p = player(log), number = log.start.slice(), was = Int32Array.from({ length: n }, (_, i) => i), now = was.slice(), since = new Int32Array(n), out = [], whose = [];
  const add = (k, ...piece) => { out.push(...piece, (number[k] + 1) / n, 0); whose.push(k); };
  // Equal numbers can't be told apart, so one stays put if its place still holds the same number, and the others move as little as possible.
  // While a merge copies its result back, some numbers are missing for a moment: they stay where they were too.
  const find = () => {
    const taken = new Uint8Array(n), away = new Map(); for (let k = 0; k < n; k++) if (p.a[was[k]] === number[k] && !taken[was[k]]) taken[was[k]] = 1; else { if (!away.has(number[k])) away.set(number[k], []); away.get(number[k]).push(k); }
    for (const list of away.values()) list.sort((a, b) => was[a] - was[b]).reverse(); if (away.size) for (let i = 0; i < n; i++) if (!taken[i]) { const k = away.get(p.a[i])?.pop(); if (k !== undefined) now[k] = i; }
  };
  for (let c = 1; c <= C; c++) {
    advance(p, Math.round(c / C * log.total)); find();
    for (let k = 0; k < n; k++) if (now[k] !== was[k]) { if (since[k] < c - 1) add(k, since[k], was[k], c - 1, was[k]); add(k, c - 1, was[k], c, now[k]); since[k] = c; was[k] = now[k]; }
  }
  for (let k = 0; k < n; k++) if (since[k] < C) add(k, since[k], was[k], C, was[k]);
  const pieces = new Float32Array(out); whose.forEach((k, i) => (pieces[i * 6 + 5] = log.sorted ? log.settled[was[k]] / Math.max(1, log.total) * C : 1e9)); return { pieces, columns: C };
}
