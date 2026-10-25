// Seeded RNG. Every source of randomness goes through one of these so a run is replayable.
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    save: () => a, load: v => { a = v >>> 0; },   // (snapshot.js: its place in the sequence, kept and put back)
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: n => Math.floor(next() * n),
    pick: arr => arr[Math.floor(next() * arr.length)],
    chance: p => next() < p,
    normal() {
      let u = 0;
      while (u === 0) u = next();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
    },
    weighted(weights) {
      let total = 0;
      for (const w of weights) total += w;
      // (NaN weights gave the last item every time, silently: a bare --salience, 23 Oct) said once, so it can't hide again
      if (!Number.isFinite(total) && !globalThis.__weightedWarned) { globalThis.__weightedWarned = true; console.error(`rng.weighted: weights sum to ${total} (first: ${weights.slice(0, 5).join(', ')})`); }
      let r = next() * total;
      for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) return i; }
      return weights.length - 1;
    },
  };
}

export function hashSeed(...parts) {
  let h = 2166136261;
  for (const ch of parts.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
