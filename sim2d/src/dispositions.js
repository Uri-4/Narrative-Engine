// PLACEHOLDER CONTENT — which traits exist, how roles tilt them, and the words used to describe
// them are stand-ins so belief births have a temperament to be coherent with. What a disposition
// *is* belongs to the designer, same as scenario.js.
//
// Each trait is a number in [0, 1]. Right now dispositions only shape which new beliefs a
// villager can come up with (via the LLM prompt and the plausibility check). They do NOT yet
// change how beliefs spread between people. Whether they should is an open decision.
import { makeRng, hashSeed } from './rng.js';

export const TRAITS = {
  piety:     ['doubts the Church', 'devout'],
  loyalty:   ['resents those above them', 'loyal to those above them'],   // was 'Lord Garen': naming him in every villager's description pulled talk toward him
  wariness:  ['welcomes strangers', 'distrusts outsiders'],
  grievance: ['content with their lot', 'feels wronged and hungry'],
  credulity: ['hard to convince', 'believes what they hear'],
  neuroticism: ['steady', 'anxious and easily torn'],   // a torn person can hold two clashing beliefs
};

// How each role nudges the traits before randomness (added, then clamped).
const ROLE_TILT = {
  priest:       { piety: 0.45, loyalty: 0.1, credulity: -0.1 },
  steward:      { loyalty: 0.45, grievance: -0.3, credulity: -0.15 },
  smith:        { grievance: 0.1, credulity: -0.1 },
  tavernkeeper: { wariness: 0.25, credulity: 0.15 },
  farmer:       { grievance: 0.15 },
  child:        { credulity: 0.3 },
};

export function makeDispositions(agents, seed) {
  const famRng = makeRng(hashSeed(seed, 'families'));
  const famTilt = {};  // households share a lean, so kin resemble each other
  for (const a of agents) famTilt[a.family] ??= Object.fromEntries(Object.keys(TRAITS).filter(k => k !== 'neuroticism').map(k => [k, famRng.normal() * 0.12]));
  const OLD = Object.keys(TRAITS).filter(k => k !== 'neuroticism');
  return agents.map(a => {
    const rng = makeRng(hashSeed(seed, 'disp', a.id));
    const tilt = ROLE_TILT[a.role] || {};
    const d = Object.fromEntries(OLD.map(k =>
      [k, Math.max(0, Math.min(1, 0.5 + (tilt[k] || 0) + famTilt[a.family][k] + rng.normal() * 0.18))]));
    // added later, on separate dice, so adding it didn't change anyone's other traits
    d.neuroticism = Math.max(0, Math.min(1, 0.5 + makeRng(hashSeed(seed, 'neuro', a.id)).normal() * 0.2));
    return d;
  });
}

// Numbers → a short phrase for prompts. Only traits that stand out from the middle are mentioned.
export function describeDisposition(d) {
  const parts = [];
  for (const [k, [lo, hi]] of Object.entries(TRAITS)) {
    const x = d[k];
    if (x > 0.8) parts.push(`strongly ${hi}`);
    else if (x > 0.62) parts.push(hi);
    else if (x < 0.2) parts.push(`strongly ${lo}`);
    else if (x < 0.38) parts.push(lo);
  }
  return parts.length ? parts.join(', ') : 'unremarkable, middling in most things';
}
