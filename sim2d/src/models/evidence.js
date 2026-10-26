// Evidence counts over discrete claims, with two memory timescales and mutation in the retelling.
//
// Each (agent, topic) keeps a pile of evidence per claim (a Dirichlet-style pseudo-count), split
// into a fast trace (what you've heard lately) and a slow trace (what you've ever been told).
// Hearing a claim adds to both. The fast trace fades in days and the slow one in months. The
// expressed stance is fast + visibility·slow, so a claim you stopped hearing drops out of speech
// but its slow mass remains, and hearing it again is amplified by `priming` (resurfacing).
// A speaker retells a claim ∝ weight^sharpness, and with probability `mutate` garbles it into a
// variant claim (same lineage, drifted value), so stories get distorted as they travel.
//
// Character: beliefs are unordered stories, not points on an axis. Contradiction and latency
// come for free (losing stories keep their counts). Counts add up, so a region's macro-state is
// just the sum of its people's counts. The price: every stance must be a discrete claim.
import { convictionWord } from '../claims.js';
import { appealFor } from '../appeal.js';

export const EVIDENCE = {
  id: 'evidence',
  name: 'The memory keeper',
  tech: 'Evidence counts with two memory speeds',
  blurb: 'Keeps a tally of every telling. Old stories fade but never vanish, and come back strongly when heard again.',
  techBlurb: 'Dirichlet-style pseudo-counts per discrete claim, fast + slow decaying traces, priming on re-exposure, mutation into variant claims.',
  params: {
    sharpness:  { value: 3, min: 1, max: 6, step: 0.5, label: 'how much people repeat their main story over others', tech: 'retelling sharpness (w^β)' },   // (tuned 23-24 Oct: tests/story/memeloop.py, t8 replays then long runs L1-L4; was 2)
    fastHalf:   { value: 3, min: 0.5, max: 30, step: 0.5, label: 'days for recent hearings to fade by half', tech: 'fast-trace half-life' },
    slowHalf:   { value: 90, min: 5, max: 1000, step: 5, label: 'days for long-term memory to fade by half', tech: 'slow-trace half-life' },
    slowGain:   { value: 0.3, min: 0, max: 1, step: 0.05, label: 'how much each hearing adds to long-term memory', tech: 'slow gain' },
    visibility: { value: 0.25, min: 0, max: 1, step: 0.05, label: 'how much long-term memory shows in what they say', tech: 'slow-trace visibility' },
    priming:    { value: 1, min: 0, max: 5, step: 0.1, label: 'boost when hearing a story they used to know', tech: 'priming gain' },
    mutate:     { value: 0.05, min: 0, max: 0.5, step: 0.01, label: 'chance a retelling gets garbled', tech: 'mutation rate' },
    minVoice:   { value: 0.3, min: 0, max: 2, step: 0.05, label: 'how much they must hear before having an opinion', tech: 'min. evidence mass' },
    // experimental (see the lab report). news, saturation and chorus are on since 15 Oct: the user wants beliefs to evolve;
    // on a 10-day replay they kept 34 of 61 new beliefs alive (17 with all off) and let doubts overtake main stories
    saturation: { value: 1, min: 0, max: 2, step: 0.05, label: 'hearing a story you know well adds less', tech: 'diminishing returns: gain / (1 + s·weight of that story)' },
    novelty:    { value: 0, min: 0, max: 5, step: 0.1, label: 'extra pull of a story never heard before', tech: 'novelty bonus on first hearing' },
    fit:        { value: 0, min: 0, max: 3, step: 0.1, label: 'stories that suit your temperament land harder', tech: 'gain × (1 + fit·appeal), appeal in [-1, 1]' },
    news:       { value: 0.1, min: 0, max: 1, step: 0.05, label: 'chance someone leads with news they heard recently', tech: 'P(retell a story first heard within newsDays, else the usual choice)' },   // (tuned 23-24 Oct: tests/story/memeloop.py, t8 replays then long runs L1-L4; was 0.5)
    chorus:     { value: 1, min: 0, max: 2, step: 0.05, label: 'a doubt you hear from many different people counts more each time', tech: 'critical mass, doubts only: gain × (1 + chorus·(distinct tellers − 1)) unless it is already your main story' },
    selfEcho:   { value: 1, min: 0, max: 5, step: 0.1, label: 'when a topic comes up, a belief about yourself on it gets stronger', tech: 'on any exchange on the topic, both speakers re-hear their own claim about themselves at this strength' },
    doubtFirst: { value: 0.5, min: 0, max: 3, step: 0.1, label: 'first time you hear about a new question, part of you doubts it (more if hard to convince)', tech: 'on first hearing on a born topic, also hear its "nothing to it" claim at doubtFirst·(1 − credulity)' },
    communalHold: { value: 0.15, min: 0, max: 1, step: 0.05, label: 'how hard a rival story lands against what the whole village says', tech: 'gain × communalHold for any story on a question with a communal answer (sim.promoteCommunal)' },
    newsDays:   { value: 3, min: 0.25, max: 14, step: 0.25, label: 'days a story still counts as news to someone', tech: 'news window since the teller first heard it' },
  },
  create({ n, topics, claims, rng, p, disp }) {
    // grows as people are born or arrive mid-run (world version): one entry per villager id, kept dense
    const st = Array.from({ length: n }, () => ({})), grow = i => { while (st.length <= i) st.push({}); return st[i]; };
    const S = (i, topic) => grow(i)[topic] ??= new Map();
    let now = 0;   // sim minutes, counted by tick()
    const weight = e => e.fast + p.visibility.value * e.slow;
    // (Uri, 23 Oct: latent persistence, "losing ≠ gone") a belief that died stays in its holders' piles, latent: its weight
    // × its lift (0 when its meme family is dead; sim.js liftLatent sets it from the family's strength), so it is neither
    // voiced nor held until its family lifts it; revive() makes it an ordinary belief again
    const lift = new Map();
    // (memes.js kin, MEME.pool) how much one version of a story props up another in a villager's view; and whether two are one story
    let kin = null, fam = null, uptake = null, branch = null, acrossW = 0, dissW = 0;
    // (memes.js lineage) what a holder holds of each branch, over all their questions, worked out once a minute
    const lineC = new Map();
    function lineWeights(i) { const c = lineC.get(i); if (c && c.now === now) return c.m; const m = new Map();
      for (const pile of Object.values(grow(i))) for (const [id, e] of pile) { const k = branch(claims.get(id).root); if (k !== claims.get(id).root) m.set(k, (m.get(k) || 0) + W(id, e)); }
      lineC.set(i, { now, m }); return m; }
    const W = (id, e) => { const r = claims.get(id).root; return lift.has(r) ? weight(e) * lift.get(r) : weight(e); };

    function hear(pile, claim, amount, teller) {
      let slowRoot = 0;
      for (const [id, e] of pile) if (claims.get(id).root === claim.root) slowRoot += e.slow;
      const gain = amount * (1 + p.priming.value * Math.min(1, slowRoot));
      const e = pile.get(claim.id) || { fast: 0, slow: 0, first: now };   // first: when this person first heard it
      if (teller !== undefined) (e.tellers ||= new Set()).add(teller);   // who has told them it (for chorus)
      e.fast += gain;
      e.slow += gain * p.slowGain.value;
      pile.set(claim.id, e);
    }

    const told = new Map();
    const view = (i, topic) => {
      const pile = S(i, topic);
      const byRoot = new Map();
      let total = 0, lean = 0;
      for (const [id, e] of pile) {
        const c = claims.get(id), w = W(id, e);
        if (!w) continue;
        byRoot.set(c.root, (byRoot.get(c.root) || 0) + w);
        total += w; lean += w * c.value;
      }
      if (total < p.minVoice.value) return { lean: 0, conviction: 0, dominant: null, held: [], detail: 'no opinion' };
      // each version with what its family adds to it, in this villager's eyes (versions of one story still rank against each other)
      let rank = byRoot;
      if (kin && byRoot.size > 1) { rank = new Map(); for (const [r, w] of byRoot) { let x = w; for (const [s, v] of byRoot) if (s !== r) x += kin(i, r, s) * v; rank.set(r, x); } }
      // ...and on their other questions: the story behind the news, its news, told one way (across)
      if (branch) { const L = lineWeights(i), here = new Map(); for (const [r, w] of byRoot) { const k = branch(r); if (k !== r) here.set(k, (here.get(k) || 0) + w); }
        if (rank === byRoot) rank = new Map(byRoot);
        for (const [r] of byRoot) { const k = branch(r); if (k === r) continue; const other = (L.get(k) || 0) - (here.get(k) || 0); if (other > 0) rank.set(r, rank.get(r) + acrossW * other); }
        // (dissonance, Uri 26 Oct: no contradictory beliefs) a version against the side they hold more firmly on the story's other
        // questions weighs less, by how much more firmly; what is left of the question's weight is what they believe of it
        if (dissW) { const flip = k => /[+-]$/.test(k) ? k.slice(0, -1) + (k.endsWith('+') ? '-' : '+') : null;
          let before = 0, after = 0;
          for (const [r, x] of rank) { before += x; const k = branch(r), f = k !== r && flip(k);
            const gap = f ? ((L.get(f) || 0) - (here.get(f) || 0)) - ((L.get(k) || 0) - (here.get(k) || 0)) : 0;
            const y = gap > 0 ? x / (1 + dissW * gap) : x; rank.set(r, y); after += y; }
          if (before > 0) total *= after / before;
          if (total < p.minVoice.value) return { lean: 0, conviction: 0, dominant: null, held: [], detail: 'heard, not believed' }; } }
      const sum = [...rank.values()].reduce((a, b) => a + b, 0);
      const held = [...rank].map(([root, w]) => ({ root, w: w / sum })).sort((a, b) => b.w - a.w);
      const lineage = new Map();
      for (const [id, e] of pile) {
        const r = claims.get(id).root, l = lineage.get(r) || { fast: 0, slow: 0, n: 0 };
        l.fast += e.fast; l.slow += e.slow; l.n++;
        lineage.set(r, l);
      }
      return {
        lean: lean / total,
        conviction: held[0].w * (1 - Math.exp(-total / 3)),
        dominant: held[0].root, held,
        detail: [...lineage].map(([r, l]) =>
          `${r} fast ${l.fast.toFixed(1)} slow ${l.slow.toFixed(1)}${l.n > 1 ? ` (${l.n - 1} garbled)` : ''}`).join('  '),
      };
    };

    return {
      save: () => ({ now, st, lift, told }), load: v => { now = v.now; },   // (snapshot.js: what the closure holds, kept and put back)
      seed(i, claim, strength) { hear(S(i, claim.topic), claim, strength); },
      exchange(from, to, topic) {
        let heardOne = null;
        const pile = S(from, topic);
        const ids = [...pile.keys()].filter(id => W(id, pile.get(id)) > 0);
        if (!ids.length) return;
        // With chance `news`, lead with a story first heard within the news window (newest-heard most likely).
        // A multiplier on the usual choice did nothing: weight² of an old story (~900) swamps a new one (~2).
        // news = 0 skips this branch entirely, so the old behaviour (and its dice) is unchanged.
        let pick = null;
        if (p.news.value && rng.chance(p.news.value)) {
          const fresh = ids.filter(id => now - (pile.get(id).first ?? -Infinity) < p.newsDays.value * 1440);
          if (fresh.length) pick = fresh[rng.weighted(fresh.map(id => 1 / (1 + (now - pile.get(id).first) / 60)))];
        }
        let c = claims.get(pick ?? ids[rng.weighted(ids.map(id => W(id, pile.get(id)) ** p.sharpness.value))]);
        told.set(c.root, now);   // (memes.js quietDeath: when each story was last passed on)
        if (rng.chance(p.mutate.value))
          c = claims.variant(c, Math.max(-1, Math.min(1, c.value + rng.normal() * 0.25)));
        // experimental uptake switches; with all three at 0 this is exactly 1
        const heard = S(to, topic);
        let rootW = 0;
        for (const [id, e] of heard) if (claims.get(id).root === c.root) rootW += weight(e);
        let gain = 1 / (1 + p.saturation.value * rootW);
        if (!rootW) gain *= 1 + p.novelty.value;
        if (p.fit.value && disp) gain *= Math.max(0.1, 1 + p.fit.value * appealFor(claims.get(c.root).appeal, disp[to]));
        // chorus (critical mass): a story you hear from many different people lands harder each time, so a doubt
        // that everyone around you voices can overtake your main story; one person repeating it doesn't count extra
        // Only for a doubt: boosting every story by its tellers fed the main story most (everyone tells it), so the
        // village locked in harder. Tested on a replay: 27 → 17 new beliefs kept alive, at chorus 0.3.
        if (p.chorus.value) {
          const byRoot = new Map();
          for (const [id, e] of heard) { const r = claims.get(id).root; byRoot.set(r, (byRoot.get(r) || 0) + W(id, e)); }
          const main = [...byRoot].sort((x, y) => y[1] - x[1])[0]?.[0];
          if (main !== undefined && c.root !== main) {
            const tellers = new Set([from]);
            for (const [id, e] of heard) if (claims.get(id).root === c.root) e.tellers?.forEach(t => tellers.add(t));
            gain *= 1 + p.chorus.value * (tellers.size - 1);
          }
        }
        // a question with a communal answer: rival stories barely land (hard, not impossible, to overturn)
        const communal = topics.find(t => t.id === topic)?.communal;
        if (communal && c.root !== communal && !(branch && branch(c.root) !== c.root && branch(c.root) === branch(communal)) && !(!branch && fam && fam(c.root) === fam(communal))) gain *= p.communalHold.value;   // (its own side's versions aren't rivals)
        // first hearing on a question born in the village: some doubt comes with it
        if (p.doubtFirst.value && !heard.size) {
          const t = topics.find(t => t.id === topic), no = t?.doubt && claims.get(t.doubt);
          if (no && c.root !== no.id) hear(heard, no, p.doubtFirst.value * (1 - (disp?.[to]?.credulity ?? 0.5)));
        }
        if (uptake) gain *= uptake(to);   // (memes.js news hunger: a hungry listener takes it up more)
        hear(heard, c, gain, from);
        heardOne = c.root;
        // self echo: the topic came up, so whoever holds a claim about themselves on it (Isolde's "I'm no thief")
        // goes over it again. Without this, a self-defence faded in ~5 days while the rumour kept being retold to them.
        if (p.selfEcho.value) for (const who of [from, to]) {
          const mine = S(who, topic);
          for (const id of [...mine.keys()]) if (claims.get(claims.get(id).root)?.about === who) { hear(mine, claims.get(id), p.selfEcho.value); break; }
        }
        return heardOne;
      },
      sinceTold: root => told.has(root) ? now - told.get(root) : null,
      suppress(rootId) { lift.set(rootId, 0); },
      setLift(rootId, x) { if (lift.has(rootId)) lift.set(rootId, x); },
      revive(rootId) { lift.delete(rootId); },
      isLatent: rootId => lift.has(rootId),
      setKin(k, f) { kin = k; fam = f; },
      setUptake(f) { uptake = f; },
      setBranch(f, a, d = 0) { branch = f; acrossW = a; dissW = d; },
      // who still carries it (any slow trace left), latent or not
      carriers(rootId, topic) { const out = []; st.forEach((agent, i) => { for (const [id, e] of agent[topic] || []) if (claims.get(id).root === rootId && e.slow > 0) { out.push(i); break; } }); return out; },
      forget(rootId) {
        lift.delete(rootId);
        for (const agent of st) for (const pile of Object.values(agent))
          for (const id of [...pile.keys()]) if (claims.get(id).root === rootId) pile.delete(id);
      },
      tick() {
        now++;
        const ff = Math.pow(0.5, 1 / (p.fastHalf.value * 1440)), fs = Math.pow(0.5, 1 / (p.slowHalf.value * 1440));
        for (const agent of st) for (const pile of Object.values(agent))
          for (const e of pile.values()) { e.fast *= ff; e.slow *= fs; }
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
