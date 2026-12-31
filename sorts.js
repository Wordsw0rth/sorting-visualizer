// The sorting algorithms, and the list they work on. The list writes down every step, so the page can play, pause and
// scrub through a sort that has already finished. An algorithm may only touch the numbers through these methods:
//   less(i, j)     is number i smaller than number j?          one comparison, two reads
//   below(i, x)    is number i smaller than a number in hand?  one comparison, one read
//   above(i, x)    is it larger?                               the same
//   swap(i, j)     two reads, two writes
//   read(i)        one read
//   write(i, x)    one write
// It also says how much it needs besides the list:
//   hold(k)        k more numbers are kept outside the list, or fewer if k is negative. A single number in hand doesn't count
//   enter, leave   a function that calls itself begins and ends
// To explain itself, it also uses the methods of the Teacher below. They are written as s.tell?.(...), and an ordinary list
// doesn't have them, so then the words aren't even put together and cost no time.
export const COMPARE = 0, HOLD = 1, SWAP = 2, READ = 3, WRITE = 4, NOTE = 5;
const READS = [2, 1, 4, 1, 1, 0];                                    // reads and writes that each kind of step costs

export class GiveUp extends Error {}
// Random numbers from 0 to 1 that are the same every time for the same seed.
export const dice = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export class List {
  small = 16; run = 32; base = 4;                 // the largest piece Introsort leaves alone, the limit for the pieces of Timsort, and the base of the radix sorts
  constructor(values, limit, room = 4096) {
    this.a = Int32Array.from(values); this.n = values.length; this.limit = limit; this.total = 0; this.size = room; this.digits = 1; while (4 ** this.digits < this.n) this.digits++;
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
  held = 0; most = 0; holds = [0, 0]; depth = 0; deepest = 0;      // holds: after how many steps, and how many numbers from then on, in turn
  hold(k) { this.held += k; if (this.held > this.most) this.most = this.held; this.holds.push(this.total, this.held); }
  enter() { if (++this.depth > this.deepest) this.deepest = this.depth; }
  leave() { this.depth--; }
  swap(i, j) { if (i === j) return; this.log(SWAP, i, j); const x = this.a[i]; this.a[i] = this.a[j]; this.a[j] = x; }
  read(i) { this.log(READ, i, 0); return this.a[i]; }
  write(i, x) { this.log(WRITE, i, x); this.a[i] = x; }
}

// A list that also remembers why each step was taken. Its numbers go from 10 to 99. The pieces are smaller than usual, so that a short list shows every part of an algorithm.
class Teacher extends List {
  small = 4; run = 5; base = 10; notes = []; span = null; now = null;
  constructor(values, limit) { super(values, limit); this.digits = 2; this.span = [0, this.n]; this.fixed = new Int32Array(this.n).fill(0x7fffffff); }
  log(kind, i, j) { super.log(kind, i, j); this.notes.push(this.now); }
  tell(line, text, ...marks) { this.now = { line, text, marks, span: this.span }; }      // about the next step. line: of the code. marks: [place, word] for names under the numbers
  note(...what) { this.tell(...what); this.log(NOTE, 0, 0); }                            // a step of its own, in which nothing happens to the list
  range(lo, hi) { this.span = [lo, hi]; }                                                // the part of the list it works on
  fix(...all) { for (const i of all) if (this.fixed[i] > this.total) this.fixed[i] = this.total; }      // the algorithm knows that this one is in its final place
}
const row = (a, lo = 0, hi = a.length) => { const all = Array.from(a.slice(lo, hi)); return all.length > 8 ? `${all.slice(0, 3).join(", ")} … ${all.at(-1)}` : all.join(", "); };

// ---------- the algorithms. Each sorts s from lo up to, but not including, hi. The numbers in tell and note are lines of its code, further down ----------

function selection(s) {
  const { a, n } = s;
  for (let i = 0; i < n - 1; i++) {
    let least = i; s.range?.(i, n); s.note?.(1, `Which number belongs in place ${i + 1}? ${a[i]} is the smallest so far.`, [i, "smallest"]);
    for (let j = i + 1; j < n; j++) { s.tell?.(3, a[j] < a[least] ? `${a[j]} is smaller than ${a[least]}, so it is the new smallest.` : `${a[j]} is not smaller than ${a[least]}. Look further.`, [a[j] < a[least] ? j : least, "smallest"]); if (s.less(j, least)) least = j; }
    if (least === i) s.note?.(4, `${a[i]} is the smallest one left, and it is in the right place already.`); s.tell?.(4, `${a[least]} is the smallest one left. Swap it into place ${i + 1}.`); s.swap(i, least); s.fix?.(i);
  }
}

function insertion(s, lo = 0, hi = s.n, line = [0, 1, 2]) {
  const { a } = s; s.range?.(lo, hi);
  for (let i = lo + 1; i < hi; i++) {
    s.note?.(line[0], `Next is ${a[i]}. The numbers before it are in order: ${row(a, lo, i)}.`, [i, "next"]);
    for (let j = i; ; j--) {
      if (j <= lo) { s.note?.(line[1], `${a[j]} has reached the front.`); break; }
      s.tell?.(line[1], a[j] < a[j - 1] ? `${a[j]} is smaller than ${a[j - 1]}, so it has to move back.` : `${a[j]} is not smaller than ${a[j - 1]}, so it stays here.`); if (!s.less(j, j - 1)) break; s.tell?.(line[2], `Swap ${a[j]} and ${a[j - 1]}.`); s.swap(j, j - 1);
    }
  }
}

// Two pointers walk towards each other and swap whatever is on the wrong side of the pivot.
function split(s, lo, hi, p, line = [1, 2, 3, 4]) {
  const { a } = s; s.tell?.(line[0], `Sort ${row(a, lo, hi)}. The number in the middle, ${a[p]}, is the pivot.`, [p, "pivot"]); const pivot = s.read(p); let i = lo - 1, j = hi;
  for (;;) {
    do { i++; s.tell?.(line[1], a[i] < pivot ? `${a[i]} is smaller than the pivot ${pivot}. It can stay on the left.` : `${a[i]} is not smaller than the pivot ${pivot}. i stops here.`, [p, "pivot"], [i, "i"], [j, "j"]); } while (s.below(i, pivot));
    do { j--; s.tell?.(line[2], a[j] > pivot ? `${a[j]} is larger than the pivot ${pivot}. It can stay on the right.` : `${a[j]} is not larger than the pivot ${pivot}. j stops here.`, [p, "pivot"], [i, "i"], [j, "j"]); } while (s.above(j, pivot));
    if (i >= j) { s.note?.(line[3], `i and j have met. Split here: ${row(a, lo, j + 1)} on the left, ${row(a, j + 1, hi)} on the right.`); return j + 1; }
    p = p === i ? j : p === j ? i : p; s.tell?.(line[3], `${a[i]} and ${a[j]} are on the wrong sides. Swap them.`, [p, "pivot"], [i, "i"], [j, "j"]); s.swap(i, j);
  }
}
function quick(s, lo = 0, hi = s.n) {
  s.enter(); if (hi - lo < 2) { if (hi > lo && s.fix) { s.range(lo, hi); s.note(5, `${s.a[lo]} is alone in its part, so it is in its final place.`); s.fix(lo); } return s.leave(); }
  s.range?.(lo, hi); const p = split(s, lo, hi, (lo + hi - 1) >> 1); quick(s, lo, p); quick(s, p, hi); s.leave();
}

// Takes the smaller front number of two sorted halves again and again, then copies the result back.
function join(s, lo, mid, hi, line = [2, 2, 3, 4]) {
  const { a } = s, out = [], last = lo === 0 && hi === s.n, far = () => (out.length ? ` Merged: ${row(out)}.` : ""); let i = lo, j = mid; s.range?.(lo, hi); s.note?.(line[0], `Merge two parts that are in order: ${row(a, lo, mid)} and ${row(a, mid, hi)}.`, [lo, "left"], [mid, "right"]);
  while (i < mid && j < hi) { s.tell?.(line[1], (a[i] === a[j] ? `Both front numbers are ${a[i]}. The left one goes first.` : `The front numbers are ${a[i]} and ${a[j]}. ${Math.min(a[i], a[j])} is smaller, so it goes first.`) + far(), [i, "left"], [j, "right"]); out.push(s.less(j, i) ? a[j++] : a[i++]); s.hold(1); }
  while (i < mid) { s.tell?.(line[2], `The right part is used up, so ${a[i]} follows.${far()}`, [i, "left"]); out.push(s.read(i++)); s.hold(1); } while (j < hi) { s.tell?.(line[2], `The left part is used up, so ${a[j]} follows.${far()}`, [j, "right"]); out.push(s.read(j++)); s.hold(1); }
  for (let k = 0; k < out.length; k++) { s.tell?.(line[3], `Copy the result back: ${out[k]} goes to place ${lo + k + 1}.`); s.write(lo + k, out[k]); s.hold(-1); if (last) s.fix?.(lo + k); }
}
function merge(s, lo = 0, hi = s.n) {
  s.enter(); if (hi - lo < 2) return s.leave(); const mid = (lo + hi) >> 1; s.range?.(lo, hi); s.note?.(0, `Split ${row(s.a, lo, hi)} into ${row(s.a, lo, mid)} and ${row(s.a, mid, hi)}. Sort the left half first.`); merge(s, lo, mid); merge(s, mid, hi); join(s, lo, mid, hi); s.leave();
}

function heap(s, lo = 0, hi = s.n, line = [0, 2, 3, 4]) {
  const { a } = s, whole = lo === 0 && hi === s.n, sink = (i, n, l) => {
    for (;;) {
      let c = 2 * i + 1; if (c >= n) return; const at = lo + i;
      if (c + 1 < n) { const x = a[lo + c], y = a[lo + c + 1]; s.tell?.(l, x === y ? `${a[at]} has two equal children, ${x} and ${y}.` : `${a[at]} has the children ${x} and ${y}. ${Math.max(x, y)} is larger.`, [at, "parent"], [lo + (x < y ? c + 1 : c), "child"]); if (s.less(lo + c, lo + c + 1)) c++; }
      s.tell?.(l, a[at] < a[lo + c] ? `${a[at]} is smaller than its child ${a[lo + c]}, so it has to sink.` : `${a[at]} is not smaller than its child ${a[lo + c]}, so it stays here.`, [at, "parent"], [lo + c, "child"]); if (!s.less(at, lo + c)) return;
      s.tell?.(l, `Swap ${a[at]} and ${a[lo + c]}.`, [at, "parent"], [lo + c, "child"]); s.swap(at, lo + c); i = c;
    }
  };
  const n = hi - lo; s.range?.(lo, hi); for (let i = (n >> 1) - 1; i >= 0; i--) { s.note?.(line[0], `Build the heap: is ${a[lo + i]} larger than its children?`, [lo + i, "parent"]); sink(i, n, line[0]); }
  for (let e = n - 1; e > 0; e--) { s.range?.(lo, lo + e); s.tell?.(line[1], `${a[lo]} is on top, so it is the largest one left. Swap it to the end of the heap.`); s.swap(lo, lo + e); if (whole) s.fix?.(lo + e); if (e > 1) s.note?.(line[2], `${a[lo]} is on top now. It sinks until no child is larger.`, [lo, "parent"]); sink(0, e, line[3]); } if (whole) s.fix?.(lo);
}

// Radix sorts look at one digit at a time and never compare two numbers. They count in base 4 here, and in ordinary base 10 when they explain themselves.
function deal(s, lo, hi, d, line, done) {
  const name = d ? "first" : "last", digit = (x) => Math.floor(x / s.base ** d) % s.base, piles = Array.from({ length: s.base }, () => []); s.range?.(lo, hi);
  for (let i = lo; i < hi; i++) { s.tell?.(line[0], `The ${name} digit of ${s.a[i]} is ${digit(s.a[i])}, so it goes on pile ${digit(s.a[i])}.`); const x = s.read(i); piles[digit(x)].push(x); s.hold(1); }
  let k = lo; piles.forEach((p, c) => { for (const x of p) { s.tell?.(line[1], `Pick up the piles in order: ${x} comes from pile ${c} and goes to place ${k + 1}.`); s.write(k++, x); s.hold(-1); if (done) s.fix?.(k - 1); } }); return piles.map((p) => p.length);
}
function radixLast(s) { for (let d = 0; d < s.digits; d++) { s.range?.(0, s.n); s.note?.(0, d ? `Now the first digit. Numbers on the same pile keep their order.` : `Begin with the last digit of every number.`); deal(s, 0, s.n, d, [1, 2], d === s.digits - 1); } }
function radixFirst(s, lo = 0, hi = s.n, d = s.digits - 1) {
  s.enter(); if (hi - lo < 2 || d < 0) { for (let i = lo; i < hi; i++) s.fix?.(i); return s.leave(); }
  s.range?.(lo, hi); s.note?.(d === s.digits - 1 ? 0 : 3, d === s.digits - 1 ? `Begin with the first digit of every number.` : `${row(s.a, lo, hi)} have the same first digit. Sort them by the last one.`); let at = lo; for (const n of deal(s, lo, hi, d, [1, 2])) { radixFirst(s, at, at + n, d - 1); at += n; } s.leave();
}

// Quick sort that leaves small pieces for one insertion sort at the end, and turns to heap sort when the splits go badly.
function intro(s) {
  const { a } = s, part = (lo, hi, deep) => {
    s.enter();
    while (hi - lo > s.small) {
      s.range?.(lo, hi); if (!deep--) { s.note?.(5, `Too many splits. Heap sort takes over for ${row(a, lo, hi)}.`); heap(s, lo, hi, [5, 5, 5, 5]); return s.leave(); }
      const mid = (lo + hi) >> 1, three = (i, j) => { s.tell?.(2, a[i] < a[j] ? `First, middle and last: ${a[i]} is smaller than ${a[j]}, so they change places.` : `First, middle and last: ${a[j]} and ${a[i]} are in order.`); if (!s.less(i, j)) return false; s.tell?.(2, `Swap ${a[i]} and ${a[j]}.`); s.swap(i, j); return true; };
      three(mid, lo); if (three(hi - 1, mid)) three(mid, lo); const p = split(s, lo, hi, mid, [2, 3, 3, 4]); part(p, hi, deep); hi = p;
    }
    if (hi > lo && s.note) { s.range(lo, hi); s.note(1, `${row(a, lo, hi)}: small enough. Leave this piece for the end.`); }
    s.leave();
  };
  part(0, s.n, 2 * Math.floor(Math.log2(s.n))); insertion(s, 0, s.n, [6, 6, 6]);
}

// Finds stretches that are in order already, makes short ones longer with insertion sort, and merges neighbours of similar length.
function tim(s) {
  const { a, n } = s, runs = []; let least = n, odd = 0; while (least >= s.run) { odd |= least & 1; least >>= 1; } least += odd;
  const mergeAt = (k) => { const [lo, x] = runs[k], [mid, y] = runs[k + 1]; join(s, lo, mid, mid + y, [3, 4, 4, 5]); runs.splice(k, 2, [lo, x + y]); };
  for (let lo = 0; lo < n;) {
    let hi = lo + 1; s.range?.(lo, n);
    if (hi < n) {
      const see = (down) => s.tell?.(0, `${a[hi]} is ${a[hi] < a[hi - 1] ? "" : "not "}smaller than ${a[hi - 1]}. ${(a[hi] < a[hi - 1]) === down ? `The stretch goes ${down ? "down" : "up"} so far.` : "The stretch ends here."}`);
      s.tell?.(0, `${a[hi]} is ${a[hi] < a[lo] ? "smaller than" : "not smaller than"} ${a[lo]}, so this stretch goes ${a[hi] < a[lo] ? "down" : "up"}.`);
      if (s.less(hi++, lo)) { while (hi < n && (see(true), s.less(hi, hi - 1))) hi++; for (let i = lo, j = hi - 1; i < j;) { s.tell?.(1, `Turn the stretch around: swap ${a[i]} and ${a[j]}.`); s.swap(i++, j--); } }
      else while (hi < n && (see(false), !s.less(hi, hi - 1))) hi++;
    }
    const end = Math.min(n, Math.max(hi, lo + least));
    for (; hi < end; hi++) {                                       // binary insertion: find the place by halving, then move the rest up
      s.range?.(lo, end); s.tell?.(2, `The stretch is short, so ${a[hi]} joins it. Where does it belong in ${row(a, lo, hi)}?`, [hi, "next"]); const x = s.read(hi); let l = lo, r = hi;
      while (l < r) { const m = (l + r) >> 1; s.tell?.(2, `Look in the middle: ${a[m]} is ${a[m] > x ? "larger than" : "not larger than"} ${x}, so ${x} goes ${a[m] > x ? "before" : "after"} it.`); if (s.above(m, x)) r = m; else l = m + 1; }
      for (let k = hi; k > l; k--) { s.tell?.(2, `Make room for ${x}: ${a[k - 1]} moves up.`); const y = s.read(k - 1); s.tell?.(2, `Make room for ${x}: ${y} moves up.`); s.write(k, y); } if (l < hi) { s.tell?.(2, `Put ${x} in place ${l + 1}.`); s.write(l, x); }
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
  const { a, n } = s;
  for (const g of [701, 301, 132, 57, 23, 10, 4, 1]) if (g < n) {
    s.note?.(0, g > 1 ? `Compare numbers that are ${g} places apart.` : "Now compare neighbours. Most numbers are close to home already.");
    for (let i = g; i < n; i++) for (let j = i; j >= g; j -= g) { s.tell?.(2, a[j] < a[j - g] ? `${a[j]} is smaller than ${a[j - g]}, so it has to move back.` : `${a[j]} is not smaller than ${a[j - g]}, so it stays here.`); if (!s.less(j, j - g)) break; s.tell?.(3, `Swap ${a[j]} and ${a[j - g]}.`); s.swap(j, j - g); }
  }
}

// Two neighbours change places if they are the wrong way round.
function pair(s, i, line) { const { a } = s; s.tell?.(line[0], a[i + 1] < a[i] ? `${a[i + 1]} is smaller than ${a[i]}: the wrong way round.` : `${a[i + 1]} is not smaller than ${a[i]}. They stay.`); if (!s.less(i + 1, i)) return false; s.tell?.(line[1], `Swap ${a[i]} and ${a[i + 1]}.`); s.swap(i, i + 1); return true; }
function bubble(s) {
  for (let end = s.n - 1; end > 0;) {
    s.range?.(0, end + 1); s.note?.(1, "Start a new round at the left."); let last = 0; for (let i = 0; i < end; i++) if (pair(s, i, [2, 3])) last = i;
    s.note?.(0, last ? `${s.a[last + 1]} has reached its place. Everything to the right of the last swap is done.` : "Everything is in order now."); if (s.fix) for (let i = last + 1; i <= end; i++) s.fix(i); end = last;
  } s.fix?.(0);
}

function cocktail(s) {
  const done = (lo, hi) => { if (s.fix) for (let i = lo; i <= hi; i++) s.fix(i); };
  for (let lo = 0, hi = s.n - 1; lo < hi;) {
    s.range?.(lo, hi + 1); s.note?.(1, "Go right. The largest number left travels along."); let last = lo; for (let i = lo; i < hi; i++) if (pair(s, i, [1, 1])) last = i; done(last + 1, hi); hi = last; if (lo >= hi) { done(lo, hi); break; }
    s.range?.(lo, hi + 1); s.note?.(2, "Go left. The smallest number left travels along."); last = hi; for (let i = hi; i > lo; i--) if (pair(s, i - 1, [2, 2])) last = i; done(lo, last - 1); lo = last; if (lo >= hi) done(lo, hi);
  }
}

function gnome(s) {
  const { a } = s; for (let i = 1; i < s.n;) { if (i === 0) { s.note?.(3, "This is the left end, so step forward."); i++; continue; } s.tell?.(a[i] < a[i - 1] ? 1 : 3, a[i] < a[i - 1] ? `${a[i]} is smaller than ${a[i - 1]}: the wrong way round.` : `${a[i]} is not smaller than ${a[i - 1]}. Step forward.`, [i, "gnome"]); if (s.less(i, i - 1)) { s.tell?.(2, `Swap ${a[i]} and ${a[i - 1]}, and step back.`, [i - 1, "gnome"]); s.swap(i, i - 1); i--; } else i++; }
}

// A sorting network: which places it compares depends only on the length of the list. This form works for any length.
function bitonic(s) {
  const { a } = s, put = (i, j, up) => {
    const wrong = up ? a[j] < a[i] : a[i] < a[j]; s.tell?.(1, `This part should go ${up ? "up" : "down"}. ${a[i]} and ${a[j]} are ${wrong ? "the wrong way round" : "fine"}.`); if (up ? s.less(j, i) : s.less(i, j)) { s.tell?.(2, `Swap ${a[i]} and ${a[j]}.`); s.swap(i, j); } };
  const even = (lo, n, up) => { s.enter(); if (n < 2) return s.leave(); let m = 1; while (m * 2 < n) m *= 2; s.range?.(lo, lo + n); s.note?.(m * 2 >= n && n > 2 ? 1 : 3, m > 1 ? `Compare numbers that are ${m} places apart.` : "Compare neighbours."); for (let i = lo; i < lo + n - m; i++) put(i, i + m, up); even(lo, m, up); even(lo + m, n - m, up); s.leave(); };
  const sort = (lo, n, up) => { s.enter(); if (n < 2) return s.leave(); const m = n >> 1; if (n > 2) { s.range?.(lo, lo + n); s.note?.(0, `Sort ${row(a, lo, lo + m)} so that it goes ${up ? "down" : "up"}, and ${row(a, lo + m, lo + n)} so that it goes ${up ? "up" : "down"}.`); } sort(lo, m, !up); sort(lo + m, n - m, up); even(lo, n, up); s.leave(); }; sort(0, s.n, true);
}

function bogo(s, random) {
  const { a } = s, sorted = () => { for (let i = 1; i < s.n; i++) { s.tell?.(0, a[i] < a[i - 1] ? `${a[i]} is smaller than ${a[i - 1]}, so the list isn't sorted.` : `${a[i]} is not smaller than ${a[i - 1]}. Fine so far.`); if (s.less(i, i - 1)) return false; } return true; };
  while (!sorted()) { s.note?.(1, "Shuffle everything and hope for the best."); for (let i = s.n - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); s.tell?.(1, `Shuffle: ${a[i]} and ${a[j]} change places.`); s.swap(i, j); } }
}

// The order is the one of the video that inspired this.
export const ALGORITHMS = [
  { id: "selection", name: "Selection sort", colour: "#ff3b3b", about: "Looks through everything that is left for the smallest number, and puts it next.", use: "short lists where writing is slow or wears something out: it swaps at most once per place.", gives: "Always n², even if the list is sorted already.", best: "sorted already. It makes every comparison anyway.", worst: "every round has to swap. The comparisons never change.",
    code: ["for every place, from the left:", "  take the number there as the smallest", "  look at every number after it:", "    if it is smaller, it is the new smallest", "  swap the smallest into the place"], run: selection },
  { id: "insertion", name: "Insertion sort", colour: "#ff7a1a", about: "Takes the next number and moves it back until it fits, like sorting a hand of cards.", use: "short lists, and lists that are nearly sorted. Faster sorts use it for their last small pieces.", gives: "n², but very quick on a list that is nearly sorted.", best: "sorted already.", worst: "reversed, so every number goes all the way to the front.",
    code: ["for every number, from the second one:", "  while it is smaller than the one before it:", "    swap the two"], run: insertion },
  { id: "quick", name: "Quick sort", colour: "#19e3ff", about: "Picks one number, moves smaller ones to its left and larger ones to its right, then does the same on both sides.", use: "large lists in memory, when average speed matters most and equal items may change places.", gives: "n log n on average, n² at worst.", best: "sorted already, so it always picks the middle.", worst: "built so that it nearly always picks one of the smallest numbers left.",
    code: ["to sort a part of the list:", "  the number in the middle is the pivot", "  i goes right, past everything smaller", "  j goes left, past everything larger", "  if they haven't met, swap the two and go on", "  then sort the left and the right part"], run: quick },
  { id: "merge", name: "Merge sort", colour: "#ff2e9a", about: "Sorts each half by itself, then merges the two by always taking the smaller front number.", use: "linked lists, data too big for memory, and when equal items must keep their order.", gives: "Always n log n, but needs room for a copy.", best: "sorted already, so one half is used up early.", worst: "both halves run out together, so no comparison is saved.",
    code: ["split the list in two halves, and sort each", "merge the two halves:", "  take the smaller of the front numbers", "  if one half is used up, take the rest", "  copy the result back"], run: merge },
  { id: "heap", name: "Heap sort", colour: "#b8ff2e", about: "Arranges the list as a heap, with the largest number on top, then takes the top off again and again.", use: "when memory is tight and no list is allowed to be slow, as in small devices.", gives: "Always n log n, with no extra room.", best: "reversed. That is a heap already.", worst: "built so that almost every number put on top sinks all the way down.",
    code: ["build a heap: no child is larger than its parent", "until the heap is empty:", "  swap the top to the end of the heap", "  let the new top sink:", "    swap it with its larger child, if that is larger"], run: heap },
  { id: "radix-lsd", name: "Radix sort (LSD)", colour: "#8f7bff", about: "Deals the numbers into piles by their last digit, then by the one before it, up to the first.", use: "very many numbers or codes that are all equally short.", gives: "n × digits, and it never compares two numbers.", best: "there is none. Every list takes the same steps.", worst: "there is none. Every list takes the same steps.",
    code: ["for every digit, beginning with the last:", "  put each number on the pile of its digit", "  pick up the piles in order"], run: radixLast },
  { id: "radix-msd", name: "Radix sort (MSD)", colour: "#e05cff", about: "Deals the numbers into piles by their first digit, then sorts every pile by the next one.", use: "texts and codes of different lengths. It stops as soon as they are told apart.", gives: "n × digits, and it never compares two numbers.", best: "there is none. Every list takes the same steps.", worst: "there is none. Every list takes the same steps.",
    code: ["begin with the first digit:", "  put each number on the pile of its digit", "  pick up the piles in order", "  sort each pile by the next digit"], run: radixFirst },
  { id: "intro", name: "Introsort", colour: "#2effc3", about: "Quick sort that switches to heap sort if it goes badly, and lets insertion sort finish. It is what std::sort in C++ usually is.", use: "everyday use, when equal items may change places: quick on average, never very slow.", gives: "Always n log n.", best: "sorted already.", worst: "the picks go so badly that heap sort has to take over.",
    code: ["to sort a part of the list:", "  if it is small, leave it for the end", "  the pivot is the middle one of three numbers", "  move smaller numbers left, larger ones right", "  do the same with both parts", "  after too many splits: heap sort", "at the end: insertion sort for everything"], run: intro },
  { id: "tim", name: "Timsort", colour: "#ffd91a", about: "Finds stretches that are in order already and merges them. Java uses it to sort objects.", use: "real data, which is often partly in order, and when equal items must keep their order. Chrome sorts JavaScript arrays with it.", gives: "n log n, and only n when the list is sorted already.", best: "sorted already, so it only checks.", worst: "nothing is in order yet, and no merge ends early.",
    code: ["find a stretch that is in order already", "  if it goes down, turn it around", "  if it is short, insert the next numbers", "merge stretches of similar length:", "  take the smaller of the front numbers", "  copy the result back"], run: tim },
  { id: "shell", name: "Shell sort", colour: "#4d8dff", about: "Insertion sort with long jumps first, then shorter and shorter ones.", use: "medium lists on small devices: little code, no extra memory.", gives: "Between n log n and n², depending on the jumps.", best: "sorted already.", worst: "nobody knows the true one. This is the slowest list found by trying many.",
    code: ["for every gap, from large to 1:", "  for every number:", "    while it is smaller than the one a gap before:", "      swap the two"], run: shell },
  { id: "bubble", name: "Bubble sort", colour: "#4be36a", about: "Swaps neighbours that are the wrong way round, so the largest number left floats to the end.", use: "learning how sorting works. For real work, insertion sort is nearly always better.", gives: "n². Easy to write, slow to run.", best: "sorted already, so one round is enough.", worst: "reversed, so every pair has to swap.",
    code: ["until a round needs no swaps:", "  for all neighbours, from the left:", "    if the right one is smaller:", "      swap them"], run: bubble },
  { id: "cocktail", name: "Cocktail shaker sort", colour: "#ffb38a", about: "Bubble sort that goes back and forth.", use: "learning, and seeing what bubble sort is bad at: small numbers near the end.", gives: "n², with fewer rounds than bubble sort.", best: "sorted already, so one round is enough.", worst: "reversed, so every pair has to swap.",
    code: ["until everything is in place:", "  go right, and swap neighbours if needed", "  go left, and do the same"], run: cocktail },
  { id: "gnome", name: "Gnome sort", colour: "#a9c7ff", about: "Steps forward while the order is right. If not, it swaps and steps back.", use: "the shortest possible code. Insertion sort does the same with less work.", gives: "n². Insertion sort that walks everywhere.", best: "sorted already.", worst: "reversed, so every number walks all the way back.",
    code: ["until the right end is reached:", "  if the number is smaller than the one before:", "    swap them and step back", "  if not, step forward"], run: gnome },
  { id: "bitonic", name: "Bitonic sort", colour: "#ff6b81", about: "Compares places in a fixed pattern, whatever the numbers are, so chips can do many at the same time.", use: "graphics cards and chips, for lists short enough to stay close to the processor.", gives: "n log² n one by one, log² n side by side.", best: "the comparisons never change. This list needs few swaps.", worst: "the comparisons never change. This list needs many swaps.",
    code: ["sort one half down and the other half up", "compare numbers at a fixed distance:", "  swap them if they are the wrong way round", "halve the distance and repeat"], run: bitonic },
  { id: "bogo", name: "Bogosort", colour: "#f2a8ff", few: true, about: "Shuffles until the list happens to be sorted.", use: "a laugh. Nothing else.", gives: "n × n! on average. It may never finish.", best: "sorted already, the only list it is good at.", worst: "any list that isn't sorted.",
    code: ["is the list sorted?", "if not, shuffle it and ask again"], run: bogo },
];

// Sorts a copy of the list and returns the log, with what the page needs to draw any moment of it:
//   settled   for each place, after how many steps its number stays there for good
//   notes     with teach, why each step was taken. Then settled says when the algorithm itself knows that a number is home
//   saves     copies of the list along the way, so that going back doesn't mean starting over
export function record(alg, values, seed = 1, limit = 2e7, teach = false) {
  const s = new (teach ? Teacher : List)(values, limit); let sorted = true; try { alg.run(s, alg.few ? dice(seed ^ 0x5bd1e995) : undefined); } catch (e) { if (!(e instanceof GiveUp)) throw e; sorted = false; }
  const log = { n: s.n, start: Int32Array.from(values), end: s.a, total: s.total, kind: s.kind, i: s.i, j: s.j, sorted, notes: s.notes, holds: s.holds, most: s.most, deepest: s.deepest, settled: new Int32Array(s.n), every: Math.max(2048, Math.ceil(s.total / 60)), saves: [] };
  const p = player(log);
  while (p.at < log.total) { if (p.at % log.every === 0) log.saves.push({ at: p.at, a: p.a.slice(), comparisons: p.comparisons, accesses: p.accesses }); advance(p, p.at + 1, (i, was) => { if (p.a[i] !== was) log.settled[i] = p.at + 1; }); }
  log.comparisons = p.comparisons; log.accesses = p.accesses; if (!sorted) log.settled.fill(0x7fffffff); else if (teach) log.settled = s.fixed.map((t) => Math.min(t, log.total)); return log;
}

// A list that only sorts, to find out how long the algorithm really takes. The words and the log would slow it down many times over.
class Bare extends List {
  less(i, j) { return this.a[i] < this.a[j]; }
  below(i, x) { return this.a[i] < x; }
  above(i, x) { return this.a[i] > x; }
  swap(i, j) { const x = this.a[i]; this.a[i] = this.a[j]; this.a[j] = x; }
  read(i) { return this.a[i]; }
  write(i, x) { this.a[i] = x; }
  hold() {} enter() {} leave() {}
}
// Milliseconds for one sort of this list on this computer. One sort is too short for the browser's clock, so it sorts the same list again and again:
// first to let the browser warm up, then for the measurement, which is the best of three.
export function measure(alg, values, seed = 1, teach = false, spend = 5) {
  const s = new Bare(values, Infinity, 0); if (teach) Object.assign(s, { small: 4, run: 5, base: 10, digits: 2 });
  const round = (ms) => { let runs = 0, from = performance.now(), now = from; do { for (let k = 0; k < 4; k++) { s.a.set(values); alg.run(s, alg.few ? dice(seed ^ 0x5bd1e995) : undefined); } runs += 4; now = performance.now(); } while (now - from < ms); return (now - from) / runs; };
  round(spend); const best = Math.min(round(spend), round(spend), round(spend)); return { ms: best, a: s.a };
}
export const player = (log) => ({ log, a: log.start.slice(), at: 0, comparisons: 0, accesses: 0 });
// How many numbers were kept outside the list after so many steps.
export function outside({ holds }, step) { let lo = 0, hi = holds.length / 2; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (holds[mid * 2] <= step) lo = mid; else hi = mid; } return holds[lo * 2 + 1]; }
// Plays the log up to a step. changed(place, number before) is called for each place written, before p.at moves on; touched for each place looked at.
export function advance(p, to, changed, touched) {
  const { log, a } = p;
  for (; p.at < to; p.at++) {
    const k = log.kind[p.at], i = log.i[p.at], j = log.j[p.at]; p.accesses += READS[k]; if (k <= HOLD) p.comparisons++;
    if (k === SWAP) { const x = a[i], y = a[j]; a[i] = y; a[j] = x; changed?.(i, x, j); changed?.(j, y, i); } else if (k === WRITE) { const x = a[i]; a[i] = j; changed?.(i, x, -1); }
    if (touched && k !== NOTE) { touched(i, k); if (k === COMPARE || k === SWAP) touched(j, k); }
  }
}
export function rewind(p, to) {
  const save = p.log.saves[Math.min(p.log.saves.length - 1, Math.floor(to / p.log.every))]; if (!save) { p.a.set(p.log.start); p.at = p.comparisons = p.accesses = 0; return; }
  p.a.set(save.a); p.at = save.at; p.comparisons = save.comparisons; p.accesses = save.accesses;
}
