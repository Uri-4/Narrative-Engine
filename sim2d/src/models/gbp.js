// Gaussian Belief Propagation — the brief's current leading candidate.
//
// Each (agent, topic) is a scalar variable x. Seeding adds a unary factor N(value, 1/seedPrec).
// Every pair that has ever talked is joined by a pairwise factor "x_a ≈ x_b with noise commVar".
// A conversation sends a proper BP message: the speaker's belief *minus what the listener told
// them before* (the cavity), widened by the communication noise. The listener's belief is its
// prior plus the latest message from every neighbour.
//
// Character: this is an inference algorithm for a single hidden truth. It is built to cancel
// echo chambers and drive everyone to one precision-weighted consensus. Precision only grows.
import { nearestRoot, convictionWord } from '../claims.js';

export const GBP = {
  id: 'gbp',
  name: 'The averager',
  tech: 'Gaussian belief propagation, the method in the brief',
  blurb: 'Blends everything it hears into one opinion. The village ends up agreeing, and the losing rumour disappears.',
  techBlurb: 'One Gaussian per belief, exact BP messages. Converges to one consensus; the loser is averaged away.',
  params: {
    priorPrec: { value: 0.05, min: 0.01, max: 1, step: 0.01, label: 'how firmly people start out neutral', tech: 'prior precision' },
    seedPrec:  { value: 2, min: 0.2, max: 10, step: 0.1, label: 'how firmly the first tellers believe', tech: 'seed precision per unit strength' },
    commVar:   { value: 0.2, min: 0.01, max: 2, step: 0.01, label: 'how much gets lost in each retelling', tech: 'communication noise variance' },
  },
  create({ n, topics, claims, p }) {
    // grows as people are born or arrive mid-run (world version): one entry per villager id, kept dense
    const st = Array.from({ length: n }, () => ({})), grow = i => { while (st.length <= i) st.push({}); return st[i]; };
    const S = (i, topic) => grow(i)[topic] ??= {
      uEta: 0, uLam: p.priorPrec.value, eta: 0, lam: p.priorPrec.value, inbox: new Map(),
    };
    const recompute = s => {
      s.eta = s.uEta; s.lam = s.uLam;
      for (const m of s.inbox.values()) { s.eta += m.eta; s.lam += m.lam; }
    };
    const view = (i, topic) => {
      const s = S(i, topic), mean = s.eta / s.lam, sd = Math.sqrt(1 / s.lam);
      const conviction = s.lam / (s.lam + 4);
      const dom = nearestRoot(claims, topic, mean), decided = conviction > 0.2 && !!dom;   // no claims yet → nothing to hold
      return {
        lean: mean, conviction, dominant: decided ? dom.id : null,
        held: decided ? [{ root: dom.id, w: 1 }] : [],
        detail: `μ=${mean.toFixed(2)} σ=${sd.toFixed(2)}`,
      };
    };
    return {
      save: () => ({ st }), load: () => {},   // (snapshot.js: what the closure holds, kept and put back)
      seed(i, claim, strength) {
        const s = S(i, claim.topic), prec = strength * p.seedPrec.value;
        s.uEta += prec * claim.value; s.uLam += prec; recompute(s);
      },
      exchange(from, to, topic) {
        const F = S(from, topic), L = S(to, topic);
        const back = F.inbox.get(to);
        const cLam = F.lam - (back ? back.lam : 0), cEta = F.eta - (back ? back.eta : 0);
        const lam = cLam / (1 + cLam * p.commVar.value);
        L.inbox.set(from, { eta: lam * (cEta / cLam), lam });
        recompute(L);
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
