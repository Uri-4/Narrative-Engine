// Relative Agreement (Deffuant, Amblard, Weisbuch & Faure 2002) — a bounded-confidence model.
//
// Each (agent, topic) holds an opinion x in [-1,1] and an uncertainty u. A speaker only moves a
// listener if their opinion intervals [x±u] overlap by more than the speaker's own uncertainty.
// The push is proportional to that relative overlap, and the listener's uncertainty moves too.
// Confident agents move uncertain ones, not the other way round, and people too far apart
// stop listening to each other.
//
// Character: stable factions and polarisation emerge on their own, with no one declaring them.
// Still one opinion per agent, so a defeated view survives only as a faction, never inside
// the head of someone who lost.
import { nearestRoot, convictionWord } from '../claims.js';

export const RA = {
  id: 'ra',
  name: 'The camps',
  tech: 'Relative agreement (bounded confidence)',
  blurb: 'Only listens to people who already roughly agree. The village splits into camps that stop persuading each other.',
  techBlurb: 'Bounded confidence: influence only when opinion intervals x±u overlap by more than the speaker\'s u. Stable clusters form.',
  params: {
    mu:      { value: 0.2, min: 0.01, max: 0.5, step: 0.01, label: 'how far one chat moves someone', tech: 'convergence rate μ' },
    uInit:   { value: 1.6, min: 0.2, max: 2, step: 0.05, label: 'how open-minded people with no opinion are', tech: 'initial uncertainty u₀' },
    uSeed:   { value: 0.6, min: 0.05, max: 1.5, step: 0.05, label: 'how open-minded the first tellers are', tech: 'seed uncertainty (strength 1)' },
    undecided: { value: 1.2, min: 0.2, max: 2, step: 0.05, label: 'open-mindedness above which someone counts as undecided', tech: 'undecided threshold on u' },
  },
  create({ n, topics, claims, p }) {
    // grows as people are born or arrive mid-run (world version): one entry per villager id, kept dense
    const st = Array.from({ length: n }, () => ({})), grow = i => { while (st.length <= i) st.push({}); return st[i]; };
    const S = (i, topic) => grow(i)[topic] ??= { x: 0, u: p.uInit.value };
    const view = (i, topic) => {
      const s = S(i, topic);
      const conviction = Math.max(0, 1 - s.u / 2);
      const dom = nearestRoot(claims, topic, s.x);
      const decided = s.u < p.undecided.value && !!dom;   // no claims on the topic yet → nothing to hold
      return {
        lean: s.x, conviction, dominant: decided ? dom.id : null,
        held: decided ? [{ root: dom.id, w: 1 }] : [],
        detail: `x=${s.x.toFixed(2)} u=${s.u.toFixed(2)}`,
      };
    };
    return {
      save: () => ({ st }), load: () => {},   // (snapshot.js: what the closure holds, kept and put back)
      seed(i, claim, strength) {
        const s = S(i, claim.topic);
        s.x = claim.value;
        s.u = Math.min(s.u, p.uSeed.value / strength);
      },
      exchange(from, to, topic) {
        const a = S(from, topic), b = S(to, topic);
        const h = Math.min(a.x + a.u, b.x + b.u) - Math.max(a.x - a.u, b.x - b.u);
        if (h <= a.u) return;
        const ra = h / a.u - 1;
        b.x += p.mu.value * ra * (a.x - b.x);
        b.u += p.mu.value * ra * (a.u - b.u);
      },
      tick() {},
      view,
      describe(i, topic) {
        const v = view(i, topic);
        if (!v.dominant) return null;
        return `You ${convictionWord(v.conviction)} that ${claims.get(v.dominant).label.toLowerCase()}.`;
      },
    };
  },
};
