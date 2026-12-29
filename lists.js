// The lists to sort. Numbers go from 0 to n - 1, and the same seed always gives the same list.
import { List, dice } from "./sorts.js";

export const ORDERS = [["shuffled", "Random"], ["nearly", "Nearly sorted"], ["reversed", "Reversed"], ["few", "Few values"], ["best", "Best case"], ["worst", "Worst case"]];
export const inOrder = (a) => { for (let i = 1; i < a.length; i++) if (a[i] < a[i - 1]) return false; return true; };
const swap = (a, i, j) => { const x = a[i]; a[i] = a[j]; a[j] = x; }, up = (n) => Int32Array.from({ length: n }, (_, i) => i);
function mix(a, random) { let tries = 0; do for (let i = a.length - 1; i > 0; i--) swap(a, i, Math.floor(random() * (i + 1))); while (inOrder(a) && tries++ < 50); return a; }

// best and worst depend on the algorithm, the others don't. With teach they fit the smaller pieces that explain mode works with.
export function makeList(order, n, seed, alg, teach) {
  if (teach) { const run = alg.run; alg = { ...alg, teach, run: (s, random) => { s.small = 4; s.run = 5; run(s, random); } }; }
  const random = dice(seed), a = up(n);
  if (order === "best") return best(alg, n, seed); if (order === "worst") return worst(alg, n, seed);
  if (order === "reversed") return a.reverse();
  if (order === "nearly") { const far = Math.max(1, n >> 4); do for (let k = Math.ceil(n / 10); k--;) { const i = Math.floor(random() * (n - far)); swap(a, i, i + 1 + Math.floor(random() * far)); } while (inOrder(a)); return a; }
  if (order === "few") { const kinds = Math.min(6, Math.max(2, n >> 1)); for (let i = 0; i < n; i++) a[i] = Math.round((Math.floor(i * kinds / n) + 1) / kinds * (n - 1)); }
  return mix(a, random);
}

// Numbers with two digits for explain mode, which are easier to tell apart. Their order stays the same.
export function twoDigits(list, seed) { const random = dice(seed), n = list.length, real = Array.from({ length: n }, (_, i) => 10 + Math.floor((i + random() * .8) * 90 / n)); return list.map((x) => real[x]); }

// ---------- how many steps an algorithm needs, without writing them down ----------
class Counter extends List { constructor(values) { super(values, Infinity, 0); } log() { this.total++; } }
export function steps(alg, list) { const s = new Counter(list); alg.run(s); return s.total; }
const most = (alg, lists) => lists.map((l) => [steps(alg, l), l]).reduce((a, b) => (b[0] > a[0] ? b : a))[1];

const less = (alg) => ({ run: (s) => { s.total = -steps(alg, s.a); } });          // turns the search for the most steps into one for the fewest
const some = (n, seed) => Array.from({ length: 40 }, (_, i) => mix(up(n), dice(seed + i)));

function best(alg, n, seed) { return alg.few ? up(n) : alg.id === "bitonic" ? hunt(less(alg), [up(n), ...some(n, seed)], seed) : most(less(alg), [up(n), up(n).reverse(), mix(up(n), dice(seed))]); }

function worst(alg, n, seed) {
  const any = mix(up(n), dice(seed)); if (n < 3 || alg.few) return any;
  const list = hard(alg, n, seed, any); return n <= 64 && !/radix|merge/.test(alg.id) ? hunt(alg, [list, up(n).reverse(), ...some(n, seed)], seed) : list;
}
function hard(alg, n, seed, any) {
  switch (alg.id) {
    case "insertion": case "bubble": case "cocktail": case "gnome": return up(n).reverse();
    case "selection": return up(n).map((x) => (x + 1) % n);                     // every round has to swap
    case "quick": case "intro": return most(alg, [foe(alg, n), any]);
    case "merge": return unmerge(n, 1);
    case "tim": { let run = n; while (run >= (alg.teach ? 5 : 32)) run >>= 1; return most(alg, [unmerge(n, run), any]); }
    case "heap": return most(alg, [unheap(n), up(n), any]);
    case "shell": case "bitonic": return hunt(alg, [foe(alg, n), up(n).reverse(), any], seed);
    default: return any;                                                        // a radix sort takes the same steps for every list
  }
}

// Lets the algorithm sort numbers that aren't decided yet, and decides each one as late and as badly as possible.
// After M. D. McIlroy, "A Killer Adversary for Quicksort" (1999). Until it has a value, a number counts as larger than all that have one.
function foe(alg, n) {
  const value = new Int32Array(n).fill(n), open = (x) => value[x] === n; let next = 0, last = -1;
  const compare = (x, y) => { if (x === y) return 0; if (open(x) && open(y)) { if (x === last) value[x] = next++; else value[y] = next++; } if (open(x)) last = x; else if (open(y)) last = y; return value[x] - value[y]; };
  class Foe extends Counter { less(i, j) { this.log(); return compare(this.a[i], this.a[j]) < 0; } below(i, x) { this.log(); return compare(this.a[i], x) < 0; } above(i, x) { this.log(); return compare(this.a[i], x) > 0; } }
  alg.run(new Foe(up(n))); for (let i = 0; i < n; i++) if (open(i)) value[i] = next++; return value;
}

// Merge sort backwards: hands the sorted numbers out to the two halves in turn, so that every merge has to look at all of them.
// Pieces of up to `run` numbers are left the way Timsort likes least: each new number belongs at the very front.
function unmerge(n, run) {
  const out = new Int32Array(n), deal = (x, lo) => {
    if (x.length <= run) { const r = x.slice(0, -2).reverse(); [...(x.length > 1 ? x.slice(-2) : x), ...r].forEach((v, i) => (out[lo + i] = v)); return; }
    const half = x.length >> 1, a = [], b = []; for (let i = x.length - 1; i >= 0; i--) (b.length < x.length - half && (b.length <= a.length || a.length === half) ? b : a).push(x[i]); deal(a.reverse(), lo); deal(b.reverse(), lo + half);
  }; deal([...up(n)], 0); return out;
}

// Heap sort backwards: builds the heap so that each number put on top later has to sink all the way down.
function unheap(n) { const a = up(n); for (let i = 1; i < n; i++) { swap(a, i, i - 1); for (let j = i - 1; j > 0; j = (j - 1) >> 1) swap(a, j, (j - 1) >> 1); } return a; }

// Nobody knows the hardest list for these, so this tries many small changes and keeps every one that makes it slower.
function hunt(alg, lists, seed) {
  const a = most(alg, lists).slice(), random = dice(seed), n = a.length; let top = steps(alg, a);
  for (let t = Math.round(Math.min(4000, 3e5 / n)); t--;) { const i = Math.floor(random() * n), j = Math.floor(random() * n); swap(a, i, j); const now = steps(alg, a); if (now >= top) top = now; else swap(a, i, j); }
  return a;
}
