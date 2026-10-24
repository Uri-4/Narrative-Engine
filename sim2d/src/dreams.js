// Dreams (Uri, 22 Oct: "an ambition based on their memory that updates with new memories… every night… it came to them in a
// dream"). No list of ambitions: what a villager wants from life is put into words, at night, from what has happened to them.
// Each night, everyone whose day left new memories dreams: one call (the planner's model, loaded for the midnight look anyway)
// with their memory, what else they know, and last night's ambition. The dream keeps it, reshapes it, or wants something else,
// as their life leads them; it must quote what it comes from (their memory, what they know, or the ambition before), so a dream
// can't invent a life they didn't live. An ambition that survives the nights grows stronger; one that isn't dreamed fades.
// It is in their prompt; when they have no goal, it nudges them like any aim (minds.js nudge: whether they take it up is theirs).
// What they want is theirs to say aloud, and so to spread like any belief. PLACEHOLDER: every number here, Uri's to set.
import { timed } from './calendar.js';
import { generate } from './llm.js';
import { mindOf, remember, nudge, namesIn, MIND, memText, when } from './minds.js';
import { knownText } from './ledger.js';

export const DREAM = {
  on: true,
  start: 0.4,        // strength of an ambition the night it is first dreamed
  gain: 0.15,        // ...added each night it is dreamed again (kept or reshaped)
  fade: 0.9,         // ...kept each night it isn't dreamed (no new memories, or dreamed away)
  drop: 0.15,        // below this it is gone
  told: 0.3,         // from this strength it is in their prompt
  drive: 0.5,        // from this strength, with no goal, it nudges them toward it
  named: true,       // ...only if it names someone or something of the village (minds.js namesIn, as a thread's aim must): L4's
                     // dreamed goals "seek clarity", "continue investigating", "listen to the village's needs" were all met at once
};
const first = a => a.name.split(' ')[0];
// (because last: first, the 7B wrote the field's own instruction into it, "first copy the words above…", or "changed", and every
// dream of every real run was not taken: plan-s13 21/21, fac-fert-s13 35/35)
const SCHEMA = { type: 'object', properties: { ambition: { type: 'string' }, dream: { type: 'string', enum: ['the same', 'changed', 'something else'] },
  because: { type: 'string' } }, required: ['ambition', 'dream', 'because'] };
export function dreamPrompt(sim, a, fresh) {
  const m = mindOf(sim, a.id), known = knownText(sim, a.id).replace(/\(you (saw it|heard)\)/g, '');
  return `You are ${a.name}, ${a.role === 'farmer' ? 'a farmer' : `the ${a.role}`} of Ashwick, a medieval village, asleep at night.\n` +
    `What has happened to you lately: ${memText(sim, m)}\n` + (known ? `What else you know has happened: ${known}.\n` : '') +
    `Before tonight, what you wanted from life: ${m.ambition ? m.ambition.text : 'nothing in particular'}.\n` +
    `What is new today: ${fresh.map(x => timed(x.text, sim.t)).join(' ')}\n\n` +
    `In your sleep it comes to you what you want from life. It may be the same as before, changed by what happened, or something else.\n` +
    `Say what you want from life now, whether it is the same as before, changed or something else, and the words from what has ` +
    `happened to you (above) that it comes from, copied exactly.\n` +
    `ambition: at most 12 words, in your own words, starting with a verb.\ndream: "the same", "changed" or "something else".\nbecause: the words copied from above.`;
}
// the words of what they've lived (their memory, what they know, the ambition before): what a dream must quote from
const n = x => (x || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
function quotes(sim, a, because) {
  const m = mindOf(sim, a.id), facts = new Set(n([a.name, memText(sim, m), knownText(sim, a.id), m.ambition?.text || ''].join(' ')).split(' '));
  const w = n(because).split(' ').filter(x => x.length >= 4);
  return w.length >= 3 && w.filter(x => facts.has(x)).length >= 0.8 * w.length;
}
// one night: returns [{ who, ambition, how: 'new' | 'changed' | 'kept' | 'faded' | 'not taken', because }]
export async function dreamNight(sim, opts = {}) {
  if (!DREAM.on || !MIND.on) return [];
  const out = [], sleepers = sim.agents.filter(a => !a.gone && a.role !== 'child' && a.role !== 'raider');
  const asks = sleepers.map(a => { const m = mindOf(sim, a.id), fresh = m.memory.filter(x => x.t > (m.dreamt ?? -1));
    return fresh.length ? [a, fresh] : null; }).filter(Boolean);
  const answers = await Promise.all(asks.map(([a, fresh]) => generate([{ role: 'user', content: dreamPrompt(sim, a, fresh) }],
    { format: SCHEMA, temperature: 0.7, seed: opts.seed, model: MIND.planModel || undefined })));
  const dreamt = new Set();
  asks.forEach(([a, fresh], i) => {
    const m = mindOf(sim, a.id), r = answers[i], text = (r?.ambition || '').trim().replace(/\.$/, '').replace(/^to\s+/i, '').replace(/^./, c => c.toLowerCase());
    m.dreamt = sim.t;
    const words = text.split(/\s+/).length;
    if (!r || words < 2 || words > 14 || !quotes(sim, a, r.because)) { out.push({ who: a.id, how: 'not taken', ambition: text, because: r?.because || '' }); return; }
    dreamt.add(a.id);
    const was = m.ambition, same = was && (r.dream === 'the same' || text === was.text);
    if (same) { was.strength = Math.min(1, was.strength + DREAM.gain); was.nights++; out.push({ who: a.id, how: 'kept', ambition: was.text, because: r.because }); return; }
    const reshaped = was && r.dream === 'changed';
    m.ambition = { text, strength: reshaped ? Math.min(1, was.strength + DREAM.gain) : DREAM.start, since: reshaped ? was.since : sim.t, nights: reshaped ? was.nights + 1 : 1,
      because: r.because, was: [...(was?.was || []), ...(was ? [{ text: was.text, since: was.since, until: sim.t }] : [])].slice(-5) };
    remember(sim, a.id, `On ${when(sim.t)} it came to you in a dream what you want from life: to ${text}.`);
    out.push({ who: a.id, how: reshaped ? 'changed' : 'new', ambition: text, from: was?.text || null, because: r.because });
  });
  // the rest: not dreamed tonight, it fades; and the ambition nudges those with no goal
  for (const a of sleepers) {
    const m = mindOf(sim, a.id), x = m.ambition; if (!x) continue;
    if (!dreamt.has(a.id) && (x.strength *= DREAM.fade) < DREAM.drop) { m.ambition = null; out.push({ who: a.id, how: 'faded', ambition: x.text }); continue; }
    if (!m.goal && x.strength >= DREAM.drive && (!DREAM.named || namesIn(sim, x.text).length)) nudge(sim, a.id, { aim: x.text, why: 'it is what you want from life', event: true, group: false, drive: x.strength, dream: true });
  }
  return out;
}
export const ambitionText = (sim, a) => { const x = sim.mind?.[a.id]?.ambition; return DREAM.on && x && x.strength >= DREAM.told ? `What you want from life: to ${x.text}.` : ''; };
