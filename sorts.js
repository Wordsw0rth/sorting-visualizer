// The sorting algorithms, and the list they work on. The list writes down every step, so the page can play, pause and
// scrub through a sort that has already finished. An algorithm may only touch the numbers through these methods:
//   less(i, j)     is number i smaller than number j?          one comparison, two reads
//   below(i, x)    is number i smaller than a number in hand?  one comparison, one read
//   above(i, x)    is it larger?                               the same
//   swap(i, j)     two reads, two writes
//   read(i)        one read
//   write(i, x)    one write
export const COMPARE = 0, HOLD = 1, SWAP = 2, READ = 3, WRITE = 4;
const READS = [2, 1, 4, 1, 1];                                     // reads and writes that each kind of step costs

export class GiveUp extends Error {}
// Random numbers from 0 to 1 that are the same every time for the same seed.
export const dice = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export class List {
  constructor(values, limit, room = 4096) {
    this.a = Int32Array.from(values); this.n = values.length; this.limit = limit; this.total = 0; this.size = room;
    this.kind = new Uint8Array(this.size); this.i = new Int32Array(this.size); this.j = new Int32Array(this.size);
  }
  log(kind, i, j) {
    if (this.total >= this.limit) throw new GiveUp();
    if (this.total === this.size) { this.size *= 2; for (const k of ["kind", "i", "j"]) { const more = new this[k].constructor(this.size); more.set(this[k]); this[k] = more; } }
    this.kind[this.total] = kind; this.i[this.total] = i; this.j[this.total++] = j;
  }
  less(i, j) { this.log(COMPARE, i, j); return this.a[i] < this.a[j]; }
  below(i, x) { this.log(HOLD, i, x); return this.a[i] < x; }
  above(i, x) { this.log(HOLD, i, x); return this.a[i] > x; }
  swap(i, j) { if (i === j) return; this.log(SWAP, i, j); const x = this.a[i]; this.a[i] = this.a[j]; this.a[j] = x; }
  read(i) { this.log(READ, i, 0); return this.a[i]; }
  write(i, x) { this.log(WRITE, i, x); this.a[i] = x; }
}

// ---------- the algorithms. Each sorts s from lo up to, but not including, hi ----------

function selection(s) {
  for (let i = 0; i < s.n - 1; i++) { let least = i; for (let j = i + 1; j < s.n; j++) if (s.less(j, least)) least = j; s.swap(i, least); }
}

function insertion(s, lo = 0, hi = s.n) {
  for (let i = lo + 1; i < hi; i++) for (let j = i; j > lo && s.less(j, j - 1); j--) s.swap(j, j - 1);
}

// Two pointers walk towards each other and swap whatever is on the wrong side of the pivot.
function split(s, lo, hi, pivot) {
  let i = lo - 1, j = hi;
  for (;;) { do i++; while (s.below(i, pivot)); do j--; while (s.above(j, pivot)); if (i >= j) return j + 1; s.swap(i, j); }
}
function quick(s, lo = 0, hi = s.n) {
  if (hi - lo < 2) return; const p = split(s, lo, hi, s.read((lo + hi - 1) >> 1)); quick(s, lo, p); quick(s, p, hi);
}

// Takes the smaller front number of two sorted halves again and again, then copies the result back.
function join(s, lo, mid, hi) {
  const out = []; let i = lo, j = mid;
  while (i < mid && j < hi) out.push(s.less(j, i) ? s.a[j++] : s.a[i++]);
  while (i < mid) out.push(s.read(i++)); while (j < hi) out.push(s.read(j++));
  for (let k = 0; k < out.length; k++) s.write(lo + k, out[k]);
}
function merge(s, lo = 0, hi = s.n) { if (hi - lo < 2) return; const mid = (lo + hi) >> 1; merge(s, lo, mid); merge(s, mid, hi); join(s, lo, mid, hi); }

function heap(s, lo = 0, hi = s.n) {
  const sink = (i, n) => { for (;;) { let c = 2 * i + 1; if (c >= n) return; if (c + 1 < n && s.less(lo + c, lo + c + 1)) c++; if (!s.less(lo + i, lo + c)) return; s.swap(lo + i, lo + c); i = c; } };
  const n = hi - lo; for (let i = (n >> 1) - 1; i >= 0; i--) sink(i, n); for (let e = n - 1; e > 0; e--) { s.swap(lo, lo + e); sink(0, e); }
}

// Radix sorts look at one digit at a time, in base 4, and never compare two numbers.
const digit = (x, d) => (x >> (2 * d)) & 3, digits = (n) => { let d = 1; while (4 ** d < n) d++; return d; };
function deal(s, lo, hi, d) { const piles = [[], [], [], []]; for (let i = lo; i < hi; i++) { const x = s.read(i); piles[digit(x, d)].push(x); } let k = lo; for (const p of piles) for (const x of p) s.write(k++, x); return piles.map((p) => p.length); }
function radixLast(s) { for (let d = 0, all = digits(s.n); d < all; d++) deal(s, 0, s.n, d); }
function radixFirst(s, lo = 0, hi = s.n, d = digits(s.n) - 1) { if (hi - lo < 2 || d < 0) return; let at = lo; for (const n of deal(s, lo, hi, d)) { radixFirst(s, at, at + n, d - 1); at += n; } }

// Quick sort that leaves pieces of 16 or fewer for one insertion sort at the end, and turns to heap sort when the splits go badly.
function intro(s) {
  const part = (lo, hi, deep) => {
    while (hi - lo > 16) {
      if (!deep--) return heap(s, lo, hi);
      const mid = (lo + hi) >> 1; if (s.less(mid, lo)) s.swap(mid, lo); if (s.less(hi - 1, mid)) { s.swap(hi - 1, mid); if (s.less(mid, lo)) s.swap(mid, lo); }
      const p = split(s, lo, hi, s.read(mid)); part(p, hi, deep); hi = p;
    }
  };
  part(0, s.n, 2 * Math.floor(Math.log2(s.n))); insertion(s);
}

// Finds stretches that are in order already, makes short ones longer with insertion sort, and merges neighbours of similar length.
function tim(s) {
  const n = s.n, runs = []; let least = n, odd = 0; while (least >= 32) { odd |= least & 1; least >>= 1; } least += odd;
  const mergeAt = (k) => { const [lo, a] = runs[k], [mid, b] = runs[k + 1]; join(s, lo, mid, mid + b); runs.splice(k, 2, [lo, a + b]); };
  for (let lo = 0; lo < n;) {
    let hi = lo + 1;
    if (hi < n) {
      if (s.less(hi++, lo)) { while (hi < n && s.less(hi, hi - 1)) hi++; for (let i = lo, j = hi - 1; i < j;) s.swap(i++, j--); }
      else while (hi < n && !s.less(hi, hi - 1)) hi++;
    }
    const end = Math.min(n, Math.max(hi, lo + least));
    for (; hi < end; hi++) {                                       // binary insertion: find the place by halving, then move the rest up
      const x = s.read(hi); let l = lo, r = hi; while (l < r) { const m = (l + r) >> 1; if (s.above(m, x)) r = m; else l = m + 1; }
      for (let k = hi; k > l; k--) s.write(k, s.read(k - 1)); if (l < hi) s.write(l, x);
    }
    runs.push([lo, end - lo]); lo = end;
    while (runs.length > 1) {
      let k = runs.length - 2; const len = (i) => runs[i][1];
      if ((k > 0 && len(k - 1) <= len(k) + len(k + 1)) || (k > 1 && len(k - 2) <= len(k - 1) + len(k))) mergeAt(len(k - 1) < len(k + 1) ? k - 1 : k);
      else if (len(k) <= len(k + 1)) mergeAt(k); else break;
    }
  }
  while (runs.length > 1) { const k = runs.length - 2; mergeAt(k > 0 && runs[k - 1][1] < runs[k + 1][1] ? k - 1 : k); }
}

function shell(s) {
  const gaps = [1, 4, 10, 23, 57, 132, 301, 701]; for (const g of gaps.filter((g) => g < s.n).reverse()) for (let i = g; i < s.n; i++) for (let j = i; j >= g && s.less(j, j - g); j -= g) s.swap(j, j - g);
}

function bubble(s) { for (let end = s.n - 1; end > 0;) { let last = 0; for (let i = 0; i < end; i++) if (s.less(i + 1, i)) { s.swap(i, i + 1); last = i; } end = last; } }

function cocktail(s) {
  for (let lo = 0, hi = s.n - 1; lo < hi;) {
    let last = lo; for (let i = lo; i < hi; i++) if (s.less(i + 1, i)) { s.swap(i, i + 1); last = i; } hi = last;
    last = hi; for (let i = hi; i > lo; i--) if (s.less(i, i - 1)) { s.swap(i, i - 1); last = i; } lo = last;
  }
}

function gnome(s) { for (let i = 1; i < s.n;) if (i > 0 && s.less(i, i - 1)) { s.swap(i, i - 1); i--; } else i++; }

// A sorting network: which places it compares depends only on the length of the list. This form works for any length.
function bitonic(s) {
  const put = (i, j, up) => { if (up ? s.less(j, i) : s.less(i, j)) s.swap(i, j); };
  const even = (lo, n, up) => { if (n < 2) return; let m = 1; while (m * 2 < n) m *= 2; for (let i = lo; i < lo + n - m; i++) put(i, i + m, up); even(lo, m, up); even(lo + m, n - m, up); };
  const sort = (lo, n, up) => { if (n < 2) return; const m = n >> 1; sort(lo, m, !up); sort(lo + m, n - m, up); even(lo, n, up); }; sort(0, s.n, true);
}

function bogo(s, random) {
  const sorted = () => { for (let i = 1; i < s.n; i++) if (s.less(i, i - 1)) return false; return true; };
  while (!sorted()) for (let i = s.n - 1; i > 0; i--) s.swap(i, Math.floor(random() * (i + 1)));
}

// The order is the one of the video that this is modelled on.
export const ALGORITHMS = [
  { id: "selection", name: "Selection sort", colour: "#ff3b3b", about: "Looks through everything that is left for the smallest number, and puts it next.", gives: "Always n², even if the list is sorted already.", best: "sorted already. It makes every comparison anyway.", worst: "every round has to swap. The comparisons never change.", run: selection },
  { id: "insertion", name: "Insertion sort", colour: "#ff7a1a", about: "Takes the next number and moves it back until it fits, like sorting a hand of cards.", gives: "n², but very quick on a list that is nearly sorted.", best: "sorted already.", worst: "reversed, so every number goes all the way to the front.", run: insertion },
  { id: "quick", name: "Quick sort", colour: "#19e3ff", about: "Picks one number, moves smaller ones to its left and larger ones to its right, then does the same on both sides.", gives: "n log n on average, n² at worst.", best: "sorted already, so it always picks the middle.", worst: "built so that it nearly always picks one of the smallest numbers left.", run: quick },
  { id: "merge", name: "Merge sort", colour: "#ff2e9a", about: "Sorts each half by itself, then merges the two by always taking the smaller front number.", gives: "Always n log n, but needs room for a copy.", best: "sorted already, so one half is used up early.", worst: "both halves run out together, so no comparison is saved.", run: merge },
  { id: "heap", name: "Heap sort", colour: "#b8ff2e", about: "Arranges the list as a heap, with the largest number on top, then takes the top off again and again.", gives: "Always n log n, with no extra room.", best: "reversed. That is a heap already.", worst: "built so that almost every number put on top sinks all the way down.", run: heap },
  { id: "radix-lsd", name: "Radix sort (LSD)", colour: "#8f7bff", about: "Deals the numbers into piles by their last digit, then by the one before it, up to the first.", gives: "n × digits, and it never compares two numbers.", best: "there is none. Every list takes the same steps.", worst: "there is none. Every list takes the same steps.", run: radixLast },
  { id: "radix-msd", name: "Radix sort (MSD)", colour: "#e05cff", about: "Deals the numbers into piles by their first digit, then sorts every pile by the next one.", gives: "n × digits, and it never compares two numbers.", best: "there is none. Every list takes the same steps.", worst: "there is none. Every list takes the same steps.", run: radixFirst },
  { id: "intro", name: "Introsort", colour: "#2effc3", about: "Quick sort that switches to heap sort if it goes badly, and lets insertion sort finish. It is what std::sort in C++ usually is.", gives: "Always n log n.", best: "sorted already.", worst: "the picks go so badly that heap sort has to take over.", run: intro },
  { id: "tim", name: "Timsort", colour: "#ffd91a", about: "Finds stretches that are in order already and merges them. Java uses it to sort objects.", gives: "n log n, and only n when the list is sorted already.", best: "sorted already, so it only checks.", worst: "nothing is in order yet, and no merge ends early.", run: tim },
  { id: "shell", name: "Shell sort", colour: "#4d8dff", about: "Insertion sort with long jumps first, then shorter and shorter ones.", gives: "Between n log n and n², depending on the jumps.", best: "sorted already.", worst: "nobody knows the true one. This is the slowest list found by trying many.", run: shell },
  { id: "bubble", name: "Bubble sort", colour: "#4be36a", about: "Swaps neighbours that are the wrong way round, so the largest number left floats to the end.", gives: "n². Easy to write, slow to run.", best: "sorted already, so one round is enough.", worst: "reversed, so every pair has to swap.", run: bubble },
  { id: "cocktail", name: "Cocktail shaker sort", colour: "#ffb38a", about: "Bubble sort that goes back and forth.", gives: "n², with fewer rounds than bubble sort.", best: "sorted already, so one round is enough.", worst: "reversed, so every pair has to swap.", run: cocktail },
  { id: "gnome", name: "Gnome sort", colour: "#a9c7ff", about: "Steps forward while the order is right. If not, it swaps and steps back.", gives: "n². Insertion sort that walks everywhere.", best: "sorted already.", worst: "reversed, so every number walks all the way back.", run: gnome },
  { id: "bitonic", name: "Bitonic sort", colour: "#ff6b81", about: "Compares places in a fixed pattern, whatever the numbers are, so chips can do many at the same time.", gives: "n log² n one by one, log² n side by side.", best: "the comparisons never change. This list needs few swaps.", worst: "the comparisons never change. This list needs many swaps.", run: bitonic },
  { id: "bogo", name: "Bogosort", colour: "#f2a8ff", few: true, about: "Shuffles until the list happens to be sorted.", gives: "n × n! on average. It may never finish.", best: "sorted already, the only list it is good at.", worst: "any list that isn't sorted.", run: bogo },
];

// Sorts a copy of the list and returns the log, with what the page needs to draw any moment of it:
//   settled   for each place, after how many steps its number stays there for good
//   saves     copies of the list along the way, so that going back doesn't mean starting over
export function record(alg, values, seed = 1, limit = 2e7) {
  const s = new List(values, limit); let sorted = true; try { alg.run(s, alg.few ? dice(seed ^ 0x5bd1e995) : undefined); } catch (e) { if (!(e instanceof GiveUp)) throw e; sorted = false; }
  const log = { n: s.n, start: Int32Array.from(values), end: s.a, total: s.total, kind: s.kind, i: s.i, j: s.j, sorted, settled: new Int32Array(s.n), every: Math.max(2048, Math.ceil(s.total / 60)), saves: [] };
  const p = player(log);
  while (p.at < log.total) { if (p.at % log.every === 0) log.saves.push({ at: p.at, a: p.a.slice(), comparisons: p.comparisons, accesses: p.accesses }); advance(p, p.at + 1, (i, was) => { if (p.a[i] !== was) log.settled[i] = p.at + 1; }); }
  log.comparisons = p.comparisons; log.accesses = p.accesses; if (!sorted) log.settled.fill(0x7fffffff); return log;
}
export const player = (log) => ({ log, a: log.start.slice(), at: 0, comparisons: 0, accesses: 0 });
// Plays the log up to a step. changed(place, number before) is called for each place written, before p.at moves on; touched for each place looked at.
export function advance(p, to, changed, touched) {
  const { log, a } = p;
  for (; p.at < to; p.at++) {
    const k = log.kind[p.at], i = log.i[p.at], j = log.j[p.at]; p.accesses += READS[k]; if (k <= HOLD) p.comparisons++;
    if (k === SWAP) { const x = a[i], y = a[j]; a[i] = y; a[j] = x; changed?.(i, x, j); changed?.(j, y, i); } else if (k === WRITE) { const x = a[i]; a[i] = j; changed?.(i, x, -1); }
    if (touched) { touched(i, k); if (k === COMPARE || k === SWAP) touched(j, k); }
  }
}
export function rewind(p, to) {
  const save = p.log.saves[Math.min(p.log.saves.length - 1, Math.floor(to / p.log.every))]; if (!save) { p.a.set(p.log.start); p.at = p.comparisons = p.accesses = 0; return; }
  p.a.set(save.a); p.at = save.at; p.comparisons = save.comparisons; p.accesses = save.accesses;
}
