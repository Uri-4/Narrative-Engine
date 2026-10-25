// Is this faction-level? Three wordings × two models, on 200 real beliefs and plot aims Uri labelled (faction-level-100.json,
// faction-level-200.json: yes / maybe / no; maybes left out of the score). Calls only. Needs Ollama.
//   node tests/factions/factionlevel.mjs   (MODELS=a,b and WORDINGS=stance,plain to narrow it)
// Also the 1-10 grades on faction-candidates-300/400.json (Uri, 22 Oct).
import { readFileSync, writeFileSync } from 'fs';
const { generate } = await import('../../src/llm.js');
const load = f => JSON.parse(readFileSync(new URL(f, import.meta.url))).items.map(e => ({ ...e, y: e.uri === true || e.uri === 'yes' ? 1 : e.uri === 'maybe' ? null : 0 }));
// (and the graded candidates: 7+ is faction-level, 4 or less is not, between left out)
const graded = f => JSON.parse(readFileSync(new URL(f, import.meta.url))).items.filter(e => e.grade != null).map(e => ({ ...e, kind: 'belief', y: e.grade >= 7 ? 1 : e.grade <= 4 ? 0 : null }));
const items = [...load('./faction-level-100.json'), ...load('./faction-level-200.json'), ...graded('./faction-candidates-300.json'), ...graded('./faction-candidates-400.json')];
const said = e => e.kind === 'aim' ? `Some villagers have joined together to: ${e.text}.` : `Some villagers believe: "${e.text}".`;
const YN = { type: 'object', properties: { answer: { type: 'string', enum: ['yes', 'no'] } }, required: ['answer'] };
const RY = { type: 'object', properties: { reason: { type: 'string' }, answer: { type: 'string', enum: ['yes', 'no'] } }, required: ['reason', 'answer'] };
const KINDS = ['for or against someone who holds power', 'a shared threat the village must act on together', 'justice taken into the village\'s own hands', 'a shared livelihood or burden', 'none of these'];
const KD = { type: 'object', properties: { reason: { type: 'string' }, kind: { type: 'string', enum: KINDS } }, required: ['reason', 'kind'] };
const V = {
  // (from Uri's 1-10 grades, 22 Oct: how a power stands toward people, either side; people acting together toward it; heaven's judgement)
  stance: { f: RY, q: e => `In a medieval village. ${said(e)}\nIs this about how a power stands toward the people (the lord's, the church's, the steward's, the miller's, the rich's: their rule, character or fairness, for or against), ` +
    `about people acting together toward such a power, or about what God thinks of the village? Not one person's act, a plain fact, a prediction or idle talk.\nreason: one short sentence first; then answer: "yes" or "no".`, yes: r => r?.answer === 'yes' },
  plain: { f: YN, q: e => `In a medieval village. ${said(e)}\nCould people here band together over this, again and again, as a lasting group (a faction)? Not over one person's own matter, a plain fact or idle talk.\nanswer: "yes" or "no".`, yes: r => r?.answer === 'yes' },
  reason: { f: RY, q: e => `In a medieval village. ${said(e)}\nCould people here band together over this, again and again, as a lasting group (a faction)? Not over one person's own matter, a plain fact or idle talk.\nreason: one short sentence first; then answer: "yes" or "no".`, yes: r => r?.answer === 'yes' },
  kinds: { f: KD, q: e => `In a medieval village. ${said(e)}\nWhat could a lasting group of villagers (a faction) gather around here? reason: one short sentence first; then kind, one of: ${KINDS.map(k => `"${k}"`).join(', ')}. ` +
    `"none of these" if it is one person's own matter, a plain fact or idle talk.`, yes: r => r?.kind && r.kind !== 'none of these' },
};
const models = process.env.MODELS ? process.env.MODELS.split(',') : ['llama3.2:3b', process.env.PLANNER || 'qwen2.5:7b'], out = {}, scored = items.filter(e => e.y != null);
console.log(`${items.length} items, ${scored.filter(e => e.y).length} faction-level, ${scored.filter(e => !e.y).length} not, ${items.length - scored.length} maybe (left out)\n`);
console.log('model'.padEnd(14) + 'wording'.padEnd(9) + 'caught'.padStart(10) + 'false yes'.padStart(12) + '  secs');
for (const model of models) for (const [name, v] of Object.entries(V).filter(([k]) => !process.env.WORDINGS || process.env.WORDINGS.split(',').includes(k))) {
  const t0 = Date.now(), got = [];
  for (const e of items) { const r = await generate([{ role: 'user', content: v.q(e) }], { format: v.f, temperature: 0, model }); got.push({ n: e.n, yes: !!v.yes(r), r }); }
  out[`${model} ${name}`] = got;
  const yes = n => got.find(g => g.n === n).yes, pos = scored.filter(e => e.y), neg = scored.filter(e => !e.y);
  console.log(model.padEnd(14) + name.padEnd(9) + `${pos.filter(e => yes(e.n)).length}/${pos.length}`.padStart(10) + `${neg.filter(e => yes(e.n)).length}/${neg.length}`.padStart(12) + `  ${((Date.now() - t0) / 1000).toFixed(0)}`);
}
writeFileSync(new URL('./factionlevel-results.json', import.meta.url), JSON.stringify(out, null, 1));
