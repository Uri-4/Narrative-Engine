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
  intelligence: ['slow of wit', 'quick-witted'],   // (the user, 19 Oct)
};
// (drink, a habit: not a temperament word; it's in their lore and their evenings: drink.js)

// How each role nudges the traits before randomness (added, then clamped).
const ROLE_TILT = {
  priest:       { piety: 0.45, loyalty: 0.1, credulity: -0.1 },
  steward:      { loyalty: 0.45, grievance: -0.3, credulity: -0.15 },
  smith:        { grievance: 0.1, credulity: -0.1 },
  tavernkeeper: { wariness: 0.25, credulity: 0.15 },
  farmer:       { grievance: 0.15 },
  child:        { credulity: 0.3 },
  lord:         { loyalty: 0.3, grievance: -0.35, wariness: 0.15, credulity: -0.15 },   // (loyal to the king above him)
};

// traits added later, each on its own dice, so adding them changed no one's other traits
const LATER = new Set(['neuroticism', 'intelligence']);
export function makeDispositions(agents, seed) {
  const famRng = makeRng(hashSeed(seed, 'families'));
  const famTilt = {};  // households share a lean, so kin resemble each other
  for (const a of agents) famTilt[a.family] ??= Object.fromEntries(Object.keys(TRAITS).filter(k => !LATER.has(k)).map(k => [k, famRng.normal() * 0.12]));
  const OLD = Object.keys(TRAITS).filter(k => !LATER.has(k));
  return agents.map(a => {
    const rng = makeRng(hashSeed(seed, 'disp', a.id));
    const tilt = ROLE_TILT[a.role] || {};
    const d = Object.fromEntries(OLD.map(k =>
      [k, Math.max(0, Math.min(1, 0.5 + (tilt[k] || 0) + famTilt[a.family][k] + rng.normal() * 0.18))]));
    // added later, on separate dice, so adding it didn't change anyone's other traits
    d.neuroticism = Math.max(0, Math.min(1, 0.5 + makeRng(hashSeed(seed, 'neuro', a.id)).normal() * 0.2));
    d.intelligence = Math.max(0, Math.min(1, 0.5 + makeRng(hashSeed(seed, 'wit', a.id)).normal() * 0.2));
    // alignment (Uri, 21 Oct: "an alignment system like D&D"), on its own dice: law (0 a law unto themselves .. 1 keeps to
    // custom and law) and good (0 cares only for their own .. 1 moral by nature); wider than the other traits, so the
    // extremes are there. PLACEHOLDER spread and role leans
    const AL = ALIGN_TILT[a.role] || {};
    d.law = Math.max(0, Math.min(1, 0.5 + (AL.law || 0) + makeRng(hashSeed(seed, 'law', a.id)).normal() * 0.24));
    d.good = Math.max(0, Math.min(1, 0.5 + (AL.good || 0) + makeRng(hashSeed(seed, 'good', a.id)).normal() * 0.24));
    // most drink a little, a few a lot (PLACEHOLDER spread)
    d.drink = a.role === 'child' ? 0 : Math.max(0, Math.min(1, 0.35 + makeRng(hashSeed(seed, 'drink', a.id)).normal() * 0.22));
    return d;
  });
}

const ALIGN_TILT = { priest: { law: 0.25, good: 0.2 }, steward: { law: 0.3 }, lord: { law: 0.25 }, reeve: { law: 0.2 }, stranger: { law: -0.2 } };
// alignment in a prompt (ALIGN.style): 'sentence', plain words of what kind of person they are (Uri: "lawful good may not be
// as effective as 'you are a naturally moral person who follows rules'"); 'label', the D&D words; 'off'. tests/minds/alignment.mjs
export const ALIGN = { style: 'sentence' };
export function alignmentText(d) {
  if (!d || d.law == null || ALIGN.style === 'off') return '';
  const lv = d.law > 0.62 ? 1 : d.law < 0.38 ? -1 : 0, gv = d.good > 0.62 ? 1 : d.good < 0.38 ? -1 : 0, strong = x => x > 0.82 || x < 0.18;
  if (ALIGN.style === 'label') return lv || gv ? `You are ${[['chaotic', 'neutral', 'lawful'][lv + 1], ['evil', 'neutral', 'good'][gv + 1]].filter((w, i, xs) => !(w === 'neutral' && xs.length === 2 && xs[1 - i] === 'neutral' && i === 1)).join(' ')}.` : 'You are neutral.';
  const law = lv > 0 ? (strong(d.law) ? 'You keep to custom, the law and your word, always: rules are there to be kept.' : 'You keep to custom and to your word.')
    : lv < 0 ? (strong(d.law) ? "You are a law unto yourself: custom, oaths and the lord's rules mean nothing to you." : 'You bend rules and custom when they stand in your way.') : '';
  const good = gv > 0 ? (strong(d.good) ? 'You are moral by nature: you would not wrong anyone for your own gain.' : 'You care what becomes of others.')
    : gv < 0 ? (strong(d.good) ? 'You care for no one but yourself and yours: you would wrong others if it served you.' : 'You look after yourself and yours first.') : '';
  return [law, good].filter(Boolean).join(' ');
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
