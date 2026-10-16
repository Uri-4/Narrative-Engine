// Claim registry. Root claims come from the scenario; models that let stories mutate
// in the retelling register variants here (each model owns its own copy).
export class Claims {
  constructor(list = []) {
    this.byId = new Map();
    this.variantCount = 0;
    for (const c of list) this.add({ ...c, root: c.root || c.id, gen: c.gen || 0 });
  }
  add(c) { this.byId.set(c.id, c); return c; }
  get(id) { return this.byId.get(id); }
  // a claim that left the sim (c.gone) stays here only so old log lines can still show its words
  roots(topic) { return [...this.byId.values()].filter(c => c.topic === topic && c.gen === 0 && !c.gone); }
  variant(parent, value) {
    const c = {
      id: `${parent.root}~${++this.variantCount}`, topic: parent.topic, value,
      label: parent.label, root: parent.root, parent: parent.id, gen: parent.gen + 1,
    };
    return this.add(c);
  }
  clone() { const c = new Claims(); for (const [k, v] of this.byId) c.byId.set(k, v); c.variantCount = this.variantCount; return c; }
}

export function nearestRoot(claims, topic, x) {
  let best = null, bestD = Infinity;
  for (const c of claims.roots(topic)) {
    const d = Math.abs(c.value - x);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

// Numbers → words for the dialogue prompt. Presentation only, thresholds are arbitrary.
export function convictionWord(c) {
  return c > 0.8 ? 'are certain' : c > 0.55 ? 'believe' : c > 0.3 ? 'suspect' : 'half-wonder';
}
