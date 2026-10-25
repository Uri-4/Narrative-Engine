// Mixture of Gaussians per belief — the other side of the brief's open fork.
//
// Each (agent, topic) holds up to K modes {w, μ, var}. A speaker voices one mode, sampled with
// probability ∝ w^sharpness (mostly their dominant view, sometimes a minority one). The listener
// assigns what they heard to the closest mode if it falls within `gate` standard deviations
// (a Kalman update, plus weight), otherwise it opens a new mode. When there are more than K modes,
// the two closest are merged by moment matching, so their mass is combined, not deleted.
// Weights decay with a half-life toward a floor, and the floor is what keeps a lost view latent.
//
// Character: internal contradiction and a latent minority view are representable. The mechanism
// has many knobs, and the floor/decay values are exactly the "how latent persists" decision.
import { nearestRoot, convictionWord } from '../claims.js';

export const MOG = {
  id: 'mog',
  name: 'Two minds',
  tech: 'Gaussian mixture',
  blurb: 'Can hold a main opinion and a quieter doubt. A losing rumour becomes the doubt instead of vanishing.',
  techBlurb: 'Up to K weighted Gaussian modes per belief; gated Kalman updates, moment-matched merging, weight decay to a floor (latent mode).',
  params: {
    K:         { value: 3, min: 1, max: 6, step: 1, label: 'most opinions one person can hold on a topic', tech: 'max components K' },
    gate:      { value: 2, min: 0.5, max: 4, step: 0.1, label: 'merge tolerance (higher = similar stories merge into one opinion)', tech: 'gating distance (σ)' },
    commVar:   { value: 0.04, min: 0.005, max: 0.5, step: 0.005, label: 'how much gets lost in each retelling', tech: 'communication noise variance' },
    minVar:    { value: 0.01, min: 0.001, max: 0.1, step: 0.001, label: 'sharpest an opinion can get', tech: 'component variance floor' },
    sharpness: { value: 2, min: 1, max: 6, step: 0.5, label: 'how much people repeat their main opinion over their doubts', tech: 'voicing sharpness (w^β)' },
    halfLife:  { value: 15, min: 1, max: 200, step: 1, label: 'days for an unrepeated opinion to lose half its strength', tech: 'weight half-life' },
    floor:     { value: 0.15, min: 0, max: 1, step: 0.01, label: 'weakest a faded opinion can get (it never drops below this)', tech: 'latent weight floor' },
  },
  create({ n, topics, claims, rng, p }) {
    // grows as people are born or arrive mid-run (world version): one entry per villager id, kept dense
    const st = Array.from({ length: n }, () => ({})), grow = i => { while (st.length <= i) st.push({}); return st[i]; };
    const S = (i, topic) => grow(i)[topic] ??= [];

    function observe(modes, y, v, weight) {
      let best = null, bestD = Infinity;
      for (const m of modes) {
        const d = (y - m.mu) ** 2 / (m.var + v);
        if (d < bestD) { bestD = d; best = m; }
      }
      if (best && bestD < p.gate.value ** 2) {
        const k = best.var / (best.var + v);
        best.mu += k * (y - best.mu);
        best.var = Math.max(p.minVar.value, (1 - k) * best.var);
        best.w += weight;
      } else {
        modes.push({ mu: y, var: v, w: weight });
      }
      while (modes.length > p.K.value) {
        modes.sort((a, b) => a.mu - b.mu);
        let bi = 0;
        for (let i = 1; i < modes.length - 1; i++)
          if (modes[i + 1].mu - modes[i].mu < modes[bi + 1].mu - modes[bi].mu) bi = i;
        const a = modes[bi], b = modes[bi + 1], w = a.w + b.w;
        const mu = (a.w * a.mu + b.w * b.mu) / w;
        const vr = (a.w * (a.var + (a.mu - mu) ** 2) + b.w * (b.var + (b.mu - mu) ** 2)) / w;
        modes.splice(bi, 2, { mu, var: vr, w });
      }
    }

    const view = (i, topic) => {
      const modes = S(i, topic);
      if (!modes.length || !claims.roots(topic).length) return { lean: 0, conviction: 0, dominant: null, held: [], detail: 'no opinion' };
      const total = modes.reduce((s, m) => s + m.w, 0);
      const top = modes.reduce((a, b) => (b.w > a.w ? b : a));
      const byRoot = new Map();
      for (const m of modes) {
        const r = nearestRoot(claims, topic, m.mu).id;
        byRoot.set(r, (byRoot.get(r) || 0) + m.w / total);
      }
      return {
        lean: top.mu,
        conviction: (top.w / total) * (1 - Math.exp(-total / 3)),
        dominant: nearestRoot(claims, topic, top.mu).id,
        held: [...byRoot].map(([root, w]) => ({ root, w })).sort((a, b) => b.w - a.w),
        detail: modes.map(m => `${m.mu.toFixed(2)}±${Math.sqrt(m.var).toFixed(2)}·w${m.w.toFixed(1)}`).join('  '),
      };
    };

    return {
      save: () => ({ st }), load: () => {},   // (snapshot.js: what the closure holds, kept and put back)
      seed(i, claim, strength) { observe(S(i, claim.topic), claim.value, p.minVar.value, strength); },
      exchange(from, to, topic) {
        const modes = S(from, topic);
        if (!modes.length) return;
        const m = modes[rng.weighted(modes.map(m => m.w ** p.sharpness.value))];
        const y = Math.max(-1, Math.min(1, m.mu + rng.normal() * Math.sqrt(p.commVar.value)));
        observe(S(to, topic), y, m.var + p.commVar.value, 1);
      },
      tick() {
        const f = Math.pow(0.5, 1 / (p.halfLife.value * 1440)), floor = p.floor.value;
        for (const agent of st) for (const modes of Object.values(agent))
          for (const m of modes) if (m.w > floor) m.w = Math.max(floor, m.w * f);
      },
      view,
      describe(i, topic) {
        const v = view(i, topic);
        if (!v.dominant) return null;
        let s = `You ${convictionWord(v.conviction)} that ${claims.get(v.dominant).label.toLowerCase()}.`;
        const other = v.held.find(h => h.root !== v.dominant && h.w > 0.1);
        if (other) s += ` Yet part of you wonders whether ${claims.get(other.root).label.toLowerCase()}.`;
        return s;
      },
    };
  },
};
