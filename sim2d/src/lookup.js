// Lookup when relevant (Uri, 26 Oct, approved to TEST): a villager's reply carries only what this moment calls for, pulled from what
// they hold, instead of fixed blocks of everything. Their character stays in the prompt (who they are, their temper, how they talk,
// where they are, their mood and aims); what they know comes from a store: their memories, the events they know, their views, what
// they've heard said lately, their past talks with the stranger, and the stranger's looks. Three ways in, just before the reply:
//   1. by who: an item tagged with someone in the talk or named in the line just said
//   2. by the kind of moment: a first meeting brings the stranger's looks to the table, a trade their coin and houses, a fight build
//      and wounds, a witness asked what they saw (it decides what is on the table, never what they make of it)
//   3. by meaning: the line just said, close in meaning to an item (mxbai)
// ranked by relevance × recency × charge, the top few kept. All numbers PLACEHOLDER. Off unless LOOKUP.on.
import { mindOf, when } from './minds.js';
import { chargeOf } from './memes.js';
import { Dups } from './catalogue.js';
import { timed } from './calendar.js';

export const LOOKUP = {
  on: false,
  keep: 6,          // items kept for one reply
  half: 3,          // days for an item's recency to count half
  meaningAt: 0.62,  // this close in meaning to the line just said to come in by meaning
  // the moments, from the stranger's words (and a first meeting from the talk's turns): which kinds of item each puts on the table
  moments: [
    ['first', null, ['looks']],
    ['trade', /\b(buy|sell|sold|coin|coins|penny|pence|price|pay|paid|owe|owes|debt|lend|cost|house|book|deal|trade|bargain)\b/i, ['purse', 'houses']],
    ['fight', /\b(fight|hit|strike|kill|knife|blade|sword|hurt|wound|threat|threaten|attack|beat|burn)\b/i, ['build', 'wounds']],
    ['witness', /\b(saw|see|seen|witness|watched|what happened|who did|were you there)\b/i, ['saw']],
  ],
};
const names = sim => sim.agents.filter(a => !a.gone).map(a => [a.id, a.name.split(' ')[0]]);
const idsIn = (sim, text) => new Set(names(sim).filter(([, n]) => new RegExp(`\\b${n}\\b`).test(text || '')).map(([id]) => id).concat(/stranger|blue cloak/i.test(text || '') ? ['player'] : []));

// everything a villager could bring to mind, each with whom it concerns, when, how charged, and what kind
export function storeOf(sim, cat, a) {
  const out = [], m = mindOf(sim, a.id), add = (kind, text, t, ids, charge = 0.5) => text && out.push({ kind, text, t: t ?? sim.t, ids: ids instanceof Set ? ids : new Set(ids), charge });
  for (const x of m.memory || []) add('memory', timed(x.text, sim.t), x.t, idsIn(sim, x.text));
  for (const e of sim.ledger || []) { const k = e.known?.[a.id]; if (!k) continue;
    add(k.how === 'saw it' || k.how === 'was there' || k.how === 'did it' ? 'saw' : 'event', `${e.text} (you ${k.how === 'heard' || k.how === 'was told' ? 'heard of it' : k.how === 'did it' ? 'did it' : 'saw it'})`, k.t,
      [...(e.who || []), ...(e.by || []), ...idsIn(sim, e.text)], e.harm ? 0.9 : 0.5); }
  const lens = sim.models.find(x => x.def.id === sim.lens) || sim.models[0];
  for (const t of sim.topics.filter(t => !t.open)) { const v = lens.inst.view(a.id, t.id); if (!v.dominant) continue;
    const c = sim.baseClaims.get(v.dominant); if (!c?.label) continue;
    add('view', `You hold that ${c.label.replace(/\.$/, '')}.`, cat?.entries?.get(c.id)?.origin?.t, idsIn(sim, c.label), chargeOf(sim, c.id)); }
  for (const x of sim.playerTalks?.[a.id] || []) add('talk with the stranger', timed(`On ${when(x.t)}: ${x.text}`, sim.t), x.t, ['player']);
  for (const r of (cat?.talks || []).filter(r => (r.a === a.id || r.b === a.id) && r.dialogue && r.a !== 'player' && r.b !== 'player').slice(-6))
    add('heard said', r.dialogue.split('\n').filter(l => !l.startsWith(a.name.split(' ')[0] + ':')).join(' ').slice(0, 220), r.t, idsIn(sim, r.dialogue));
  // the stranger's looks and state: only ever by moment or by meaning, never because the stranger is there (they always are)
  const L = sim.playerLooks || {};
  if (L.age) add('looks', `The stranger looks ${L.age}.`, 0, []);
  if (L.sex) add('looks', `The stranger is ${L.sex}.`, 0, []);
  if (L.build) { add('looks', `The stranger is ${L.build}.`, 0, []); add('build', `The stranger is ${L.build}.`, 0, []); }
  if (L.mark) add('looks', `The stranger has ${L.mark}.`, 0, []);
  if (sim.playerHurt) add('wounds', `The stranger is hurt: ${sim.playerHurt}.`, sim.t, []);
  const coin = sim.purses?.[a.id]?.coin ?? sim.agents[a.id]?.coin;
  if (coin != null) add('purse', `You have ${coin} coin.`, sim.t, []);
  return out;
}
let dups = null;
// what comes to mind for this reply: the few items most relevant now, as prompt lines
export async function recall(sim, cat, a, line, { turns = 0 } = {}) {
  const items = storeOf(sim, cat, a), here = new Set(['player', ...idsIn(sim, line)]);
  const moment = new Set(LOOKUP.moments.filter(([k, re]) => k === 'first' ? turns === 0 && !(sim.playerTalks?.[a.id] || []).length : re.test(line || '')).flatMap(([, , kinds]) => kinds));
  const rel = items.map(x => Math.max(
    [...x.ids].some(i => i !== 'player' && here.has(i)) || (x.ids.has('player') && x.kind !== 'looks') ? 1 : 0,   // by who
    moment.has(x.kind) ? 1 : 0));                                                                                      // by moment
  // by meaning: the line against every item not already in
  const rest = items.map((x, i) => [x, i]).filter(([, i]) => !rel[i]);
  if (rest.length && line?.trim()) {
    dups ||= cat?.dups || new Dups(sim, 'mxbai-embed-large');
    const vs = await dups.vectors([line, ...rest.map(([x]) => x.text)]).catch(() => null);
    if (vs) rest.forEach(([, i], k) => { const s = vs[k + 1].reduce((t, y, j) => t + y * vs[0][j], 0); if (s >= LOOKUP.meaningAt) rel[i] = s; });
  }
  const score = items.map((x, i) => rel[i] * 0.5 ** (Math.max(0, sim.t - x.t) / 1440 / LOOKUP.half) * (0.5 + x.charge));
  // the looks and state carry no time: as fresh as now
  items.forEach((x, i) => { if (['looks', 'build', 'wounds', 'purse', 'houses'].includes(x.kind)) score[i] = rel[i] * (0.5 + x.charge); });
  const keep = items.map((x, i) => [x, score[i]]).filter(([, s]) => s > 0).sort((p, q) => q[1] - p[1]).slice(0, LOOKUP.keep).map(([x]) => x);
  return { text: [...new Set(keep.map(x => x.text))].map(t => `- ${t}`).join('\n'), kept: keep.map(x => x.kind), moment: [...moment], store: items.length };
}
