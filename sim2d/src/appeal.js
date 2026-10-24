// Which temperaments a claim appeals to, as rated by the LLM: one number in [-1, 1] per content trait
// (+1 = people high in that trait are drawn to it, -1 = they resist it). Used by the experimental
// "fit" switch in the memory keeper. Credulity is left out: it's about how easily anyone is swayed,
// not about what a claim says.
import { generate } from './llm.js';

export const CONTENT_TRAITS = ['piety', 'loyalty', 'wariness', 'grievance'];
const PICK = (a, b) => ({
  type: 'object',
  properties: { reason: { type: 'string' }, answer: { type: 'string', enum: [a, b, 'no difference'] } },
  required: ['reason', 'answer'],
});
export const appealCache = new Map();   // label → { piety, loyalty, ... }
export let lastReasons = {};
const SIDES = {
  piety:     ['a devout churchgoer', 'a villager who doubts the Church'],
  loyalty:   ['a villager loyal to the lord', 'a villager who resents the lord'],   // (was "Lord Garen", the old name, never renamed)
  wariness:  ['a villager who distrusts outsiders', 'a villager who welcomes strangers'],
  grievance: ['a hungry villager who feels wronged', 'a villager content with their lot'],
};

// One plain question per trait ("who'd believe this sooner: a devout person or a doubter?"). Asking for
// four signed numbers at once gave near-identical tags for every claim; one choice at a time is reliable.
export async function tagAppeal(label) {
  if (appealCache.has(label)) return appealCache.get(label);
  const tags = {};
  for (const k of CONTENT_TRAITS) {
    const [hi, lo] = SIDES[k];
    const r = await generate([{ role: 'user', content:
      `A rumour in a medieval village: "${label}"\n\nWho would believe this rumour sooner: ${hi}, or ${lo}? ` +
      `If this trait has nothing to do with the rumour, answer "no difference".\nreason: first, one short sentence; then answer.` }],
      { format: PICK(hi, lo), temperature: 0, seed: 1 });
    if (!r) return null;
    tags[k] = r.answer === hi ? 1 : r.answer === lo ? -1 : 0;
    lastReasons[k] = r.reason;
  }
  appealCache.set(label, tags);
  return tags;
}

// How well a claim suits one villager, in [-1, 1].
export function appealFor(tags, disp) {
  if (!tags) return 0;
  let s = 0, n = 0;
  for (const k of CONTENT_TRAITS) if (tags[k]) { s += tags[k] * (disp[k] - 0.5) * 2; n += Math.abs(tags[k]); }
  return n ? s / n : 0;
}

// Appeal read off people instead of the LLM: a claim suits temperaments like those of the people who
// first held it (its inventor, or the scenario's first tellers). Consistent by construction, since the
// judge already checked that a born claim fits its inventor.
export function appealFromPeople(disps) {
  if (!disps.length) return null;
  return Object.fromEntries(CONTENT_TRAITS.map(k => [k, disps.reduce((s, d) => s + (d[k] - 0.5) * 2, 0) / disps.length]));
}
