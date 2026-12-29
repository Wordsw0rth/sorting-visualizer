// Every note is the height of a bar that was just touched: short bars are low, tall bars are high. The notes are kept to one
// scale so that they sound like music, and a quiet chord opens up underneath as more bars reach their place.
const SCALE = [0, 2, 4, 7, 9], hz = (s) => 146.83 * 2 ** (s / 12), LADDER = Array.from({ length: 16 }, (_, i) => SCALE[i % 5] + 12 * Math.floor(i / 5));      // D major, five notes to the octave
const LOUD = .5, GAP = .05;                       // LOUD: the whole sound, kept quiet. GAP: the shortest time between two notes

export function createSound(ctx) {
  const out = ctx.createGain(), soft = ctx.createBiquadFilter(), bed = ctx.createGain(), dark = ctx.createBiquadFilter();
  out.gain.value = LOUD; soft.type = dark.type = "lowpass"; soft.frequency.value = 2200; dark.frequency.value = 180; bed.gain.value = 0;
  dark.connect(bed).connect(out); soft.connect(out); out.connect(ctx.destination);
  for (const s of [-12, -5, 0]) for (const cents of [-4, 4]) { const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = hz(s); o.detune.value = cents; o.connect(dark); o.start(); }
  const next = [0, 0], pitch = (high) => hz(LADDER[Math.round(Math.max(0, Math.min(1, high)) * (LADDER.length - 1))]), side = (i, many) => (many > 1 ? (i ? .45 : -.45) : 0);

  function note(t, f, loud, pan, long, type = "triangle") {
    const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(); o.type = type; o.frequency.value = f; p.pan.value = pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + .008); g.gain.exponentialRampToValueAtTime(.0004, t + long); o.connect(g).connect(p).connect(soft); o.start(t); o.stop(t + long + .02);
  }
  return {
    // sides: for each sort on screen, null when it isn't running, or high: the bar just touched (0 to 1, null if none) and done: how many are in place (0 to 1)
    play(sides, t = ctx.currentTime) {
      sides.forEach((s, i) => { if (!s || s.high === null || t < next[i]) return; note(t, pitch(s.high), .062 / sides.length ** .5, side(i, sides.length), .15); next[i] = t + GAP; });
      const most = Math.max(0, ...sides.map((s) => s?.done ?? 0)), on = sides.some(Boolean); bed.gain.setTargetAtTime(on ? .012 + .045 * most * most : 0, t, on ? .25 : .35); dark.frequency.setTargetAtTime(180 + 900 * most * most, t, .25);
    },
    // The line runs over the finished bars: up the scale, then a chord.
    arrive(i, many, long, t = ctx.currentTime) {
      const loud = 1 / many ** .5; LADDER.forEach((_, k) => note(t + k / LADDER.length * long, pitch(k / (LADDER.length - 1)), .045 * loud, side(i, many), .3, "sine"));
      [0, 7, 12, 16, 24].forEach((s, k) => note(t + long + k * .05, hz(s), .075 * loud, side(i, many), 1.7, "sine"));
    },
  };
}
