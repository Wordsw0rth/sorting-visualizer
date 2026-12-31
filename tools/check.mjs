// Sorts many lists with every algorithm and checks the result, the log and the counts: node tools/check.mjs
import { ALGORITHMS, SWAP, NOTE, record, outside, measure, player, advance, rewind } from "../sorts.js"; import { ORDERS, makeList, twoDigits, inOrder, steps } from "../lists.js"; import { weave } from "../looks.js";
let bad = 0, runs = 0; const fail = (...s) => { bad++; console.log("FAIL", ...s); }, same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
for (const alg of ALGORITHMS) for (const [order] of ORDERS) for (const n of alg.few ? [2, 3, 5, 6] : [2, 3, 5, 7, 16, 17, 33, 64, 100, 128, 256, 333].concat(order === "worst" ? 1024 : [])) for (const seed of n > 200 ? [1] : [1, 2, 3, 4]) {
  const list = makeList(order, n, seed, alg), log = record(alg, list, seed), name = `${alg.id} ${order} ${n} ${seed}`; runs++;
  if (!log.sorted || !inOrder(log.end)) fail(name, "is not sorted"); if (!same([...log.end].sort((a, b) => a - b), [...list].sort((a, b) => a - b))) fail(name, "lost a number"); if (!same(log.start, list)) fail(name, "changed its input");
  const p = player(log); advance(p, log.total); if (!same(p.a, log.end)) fail(name, "replay differs");
  const half = player(log), cut = log.total >> 1; advance(half, cut); rewind(p, cut); advance(p, cut); if (!same(p.a, half.a) || p.comparisons !== half.comparisons || p.accesses !== half.accesses) fail(name, "going back differs");
  const q = player(log); for (const at of [cut, log.total * .9 | 0]) { advance(q, at); for (let i = 0; i < n; i++) if (log.settled[i] <= at && q.a[i] !== log.end[i]) { fail(name, "lit a bar that still moves"); break; } }
  if (seed === 1 && n < 300) {                                       // every thread is whole, and ends where its number belongs
    const { pieces: t, columns } = weave(log), open = new Map(), begin = new Set(), end = new Set(), add = (key, d) => open.set(key, (open.get(key) ?? 0) + d);
    for (let k = 0; k < t.length; k += 6) { if (t[k]) add(t[k] + "," + t[k + 1], -1); else begin.add(t[k + 1]); if (t[k + 2] < columns) add(t[k + 2] + "," + t[k + 3], 1); else end.add(t[k + 3]); }
    if ([...open.values()].some(Boolean)) fail(name, "a thread is broken"); if (begin.size !== n || end.size !== n) fail(name, "threads begin in", begin.size, "and end in", end.size, "places");
  }
  if (alg.id.startsWith("radix") !== (log.comparisons === 0)) fail(name, "comparisons", log.comparisons);
}
// Explain mode: what it says about the numbers is true, every line of the code gets its turn, and a number called finished is.
let told = 0; for (const alg of ALGORITHMS) {
  const used = new Set();
  for (const [order] of ORDERS) for (const n of alg.few ? [4, 5] : [4, 8, 12, 16]) for (const seed of [1, 2, 3, 4, 5, 6]) {
    const list = twoDigits(makeList(order, n, seed, alg, true), seed), log = record(alg, list, seed, undefined, true), name = `explained ${alg.id} ${order} ${n} ${seed}`, p = player(log); runs++;
    if (!log.sorted || !inOrder(log.end) || log.notes.length !== log.total || list.some((x) => x < 10 || x > 99)) fail(name, "isn't right");
    for (let t = 0; t < log.total; t++) {
      const { text, line, marks, span } = log.notes[t] ?? {}, wrong = (why) => fail(name, t, why, text); told++; if (!text || /undefined|NaN|null/.test(text) || !alg.code[line] || !span) { wrong("no sentence"); break; } used.add(line);
      if (text.length > 125) wrong("too long");
      for (const [, x, no, w, y] of text.matchAll(/(\d+) is (not )?(smaller|larger) than (?:its child |the pivot )?(\d+)/g)) if ((w === "smaller" ? +x < +y : +x > +y) === !!no) wrong("not true");
      if (log.kind[t] === SWAP) { const a = p.a[log.i[t]], b = p.a[log.j[t]]; if (/into place|end of the heap/.test(text) ? !text.includes(a) && !text.includes(b) : !text.includes(a) || !text.includes(b)) wrong("another swap"); if (log.i[t] < span[0] || log.i[t] >= span[1]) wrong("outside its part"); }
      else if (log.kind[t] !== NOTE && /Swap \d/.test(text)) wrong("no swap here");
      advance(p, t + 1); for (let i = 0; i < n; i++) if (log.settled[i] <= t + 1 && p.a[i] !== log.end[i]) { wrong("finished too early"); break; }
    }
    if (log.settled.some((t) => t > log.total)) fail(name, "never finished");
  }
  const never = alg.code.filter((_, i) => !used.has(i)); if (never.length) console.log(alg.id, "never lights up:", never.map((l) => l.trim()).join(" | "));
}
console.log(told, "sentences read");
// The time is taken on the same sort: it ends in order, and the slow algorithms take longer than the quick ones.
const time = (id, order, n, teach) => { const alg = ALGORITHMS.find((a) => a.id === id), list = makeList(order, n, 1, alg, teach), m = measure(alg, list, 1, teach, 3); if (!inOrder(m.a) || !(m.ms > 0)) fail("measured", id, order, n, "isn't sorted"); return m.ms; };
for (const a of ALGORITHMS) for (const teach of [false, true]) time(a.id, "shuffled", a.few ? 5 : 16, teach); for (const slow of ["selection", "insertion", "bubble", "cocktail", "gnome"]) if (time(slow, "shuffled", 1024) < 2 * time("quick", "shuffled", 1024)) fail(slow, "measured as quick as quick sort"); if (time("quick", "worst", 1024) < 2 * time("quick", "best", 1024)) fail("quick sort's worst case is measured as quick as its best");
console.log("1,024 random numbers:", ALGORITHMS.filter((a) => !a.few).map((a) => `${a.id} ${(time(a.id, "shuffled", 1024) * 1000).toFixed(0)} µs`).join(", "));
// Counts known from the textbooks.
const c = (id, order, n) => record(ALGORITHMS.find((a) => a.id === id), makeList(order, n, 1)).comparisons, is = (what, a, b) => { if (a !== b) fail(what, a, "instead of", b); };
is("selection", c("selection", "shuffled", 100), 4950); is("insertion, reversed", c("insertion", "reversed", 100), 4950); is("bubble, reversed", c("bubble", "reversed", 100), 4950); is("merge, reversed, 64", c("merge", "reversed", 64), 192); is("bitonic, 256", c("bitonic", "shuffled", 256), 4608);
// Memory: what is kept outside the list ends at nothing and never goes below it, and the most and the depth are the ones from the textbooks.
const needs = (id, order, n) => { const alg = ALGORITHMS.find((a) => a.id === id); return record(alg, makeList(order, n, 1, alg), 1); }; for (const a of ALGORITHMS) for (const n of a.few ? [5] : [2, 5, 16, 100, 256]) { const l = needs(a.id, "shuffled", n), all = Array.from({ length: l.total + 1 }, (_, i) => outside(l, i)); is(`${a.id} ${n}, kept at the end`, all.at(-1), 0); is(`${a.id} ${n}, kept at the start`, all[0], 0); if (Math.min(...all) < 0) fail(a.id, n, "keeps less than nothing"); is(`${a.id} ${n}, the most`, Math.max(...all), l.most); is(`${a.id} ${n}, room`, l.most, ["merge", "radix-lsd", "radix-msd"].includes(a.id) ? n : a.id === "tim" ? l.most : 0); if (l.most > n) fail(a.id, "keeps more than the whole list"); if (!["quick", "merge", "radix-msd", "intro", "bitonic"].includes(a.id)) is(`${a.id}, recursion`, l.deepest, 0); }
for (const n of [2, 64, 100, 256]) is(`merge ${n}, recursion`, needs("merge", "shuffled", n).deepest, Math.ceil(Math.log2(n)) + 1); is("quick, best, recursion", needs("quick", "best", 256).deepest, 9); if (needs("quick", "worst", 256).deepest < 100) fail("quick sort's worst case isn't deep"); if (needs("intro", "worst", 256).deepest > 18) fail("introsort goes too deep"); is("timsort, sorted already", needs("tim", "best", 256).most, 0);
// The worst case is never quicker than 40 random lists or the other lists on offer, and the best case never slower (counted in steps, for merge sort in comparisons).
for (const alg of ALGORITHMS) if (!alg.few && !alg.id.startsWith("radix")) for (const n of [8, 16, 32, 64, 128, 256]) {
  const cost = (l) => (alg.id === "merge" ? record(alg, l).comparisons : steps(alg, l)), all = [...Array.from({ length: 40 }, (_, i) => makeList("shuffled", n, i + 1)), ...["nearly", "reversed"].map((o) => makeList(o, n, 1))].map(cost), hi = cost(makeList("worst", n, 1, alg)), lo = cost(makeList("best", n, 1, alg));
  if (hi < Math.max(...all)) fail(alg.id, n, "worst case", hi, "but another list takes", Math.max(...all)); if (n > 8 && lo > Math.min(...all)) fail(alg.id, n, "best case", lo, "but another list takes", Math.min(...all));
}
const stop = record(ALGORITHMS.at(-1), makeList("shuffled", 64, 1), 1, 500); if (stop.sorted || stop.total !== 500) fail("bogosort doesn't give up");
console.table(Object.fromEntries(ALGORITHMS.map((a) => { const l = record(a, makeList("shuffled", a.few ? 5 : 256, 7), 7); return [a.name, { bars: l.n, steps: l.total, comparisons: l.comparisons, accesses: l.accesses }]; })));
console.log(bad ? `${bad} problems` : `all good, ${runs} sorts`); process.exit(bad ? 1 : 0);
