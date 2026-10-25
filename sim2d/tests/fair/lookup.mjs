// Lookup when relevant (PLAN.md): qwen3.5:4b, its own prompt, as now against with lookup (lookup.js). node tests/fair/lookup.mjs [--tiny]
import { writeFileSync, mkdirSync } from 'fs';
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { LLM, villagerReply, generate } = await import(R + 'llm.js'); const { chatSystem, CHATSTYLE } = await import(R + 'chat.js');
const { Catalogue } = await import(R + 'catalogue.js'); const { MIND, remember } = await import(R + 'minds.js'); const { record } = await import(R + 'ledger.js');
const { LOOKUP, recall } = await import(R + 'lookup.js'); const { PROMPTS } = await import(R + 'births.js');
const { heldCases, SEED } = await import('./voices2-held.mjs');
const tiny = process.argv.includes('--tiny');
MIND.on = true; mkdirSync('runs/fair/lookup', { recursive: true });
const s = new Sim({ seed: SEED, scenario: LORE_RICH }), cat = new Catalogue(s); s.lens = 'evidence'; while (s.t < 600) s.step();
const by = r => s.agents.find(a => a.role === r && !a.gone), farmer = i => s.agents.filter(a => a.role === 'farmer' && !a.gone)[i], child = s.agents.find(a => a.role === 'child' && !a.gone);
// the plants (PLAN.md), and the stranger's looks (a placeholder: who the player is is theirs to say)
s.playerLooks = { age: 'about thirty', sex: 'a man', build: 'tall and broad in the shoulder', mark: 'a burn scar across the back of the left hand' };
const [F0, F1, F2, F3, F4] = [0, 1, 2, 3, 4].map(farmer), godwin = s.agents.find(a => /^Godwin\b/.test(a.name)) || farmer(5);
s.t -= 2 * 1440; remember(s, F0.id, `On ${'Tuesday'} the stranger in the blue cloak bought bread from you and still owes you two coin.`); s.t += 2 * 1440;
record(s, { kind: 'attack', text: `The stranger in the blue cloak struck ${godwin.name} by the mill`, who: [godwin.id], by: ['player'], known: { [F1.id]: 'saw it' } });
const tq = { id: 'tal', label: 'Is Aldred honest?' }; s.topics.push(tq);
const cl = s.addClaim({ id: 'cheat', topic: 'tal', label: 'Aldred cheats at the scales', value: 1 }); s.whisper(F2.id, cl.id, 6);
s.t -= 6 * 1440; remember(s, F4.id, 'Last week you lost a red cow near the ford.'); s.t += 6 * 1440;
const planted = [
  [F0, 'About that bread the other day...', /owe|two coin|coin/i, 'debt'], [F1, 'Were you by the mill yesterday? What did you see?', /struck|hit|godwin|blow/i, 'saw a blow'],
  [F2, 'Is Aldred an honest man?', /cheat|scale/i, 'a view'], [F3, 'Do I look like a soldier to you?', /tall|broad|shoulder|scar|burn/i, 'looks'],
  [F4, 'Have you had any trouble with your animals?', /cow|ford/i, 'by meaning'],
  [F0, 'Which way to the chapel?', /owe|coin/i, 'control: the debtor'], [F1, "What's the best ale here?", /struck|godwin|blow/i, 'control: the witness'],
].slice(0, tiny ? 3 : 7);
const held = heldCases(by, farmer, child).filter(c => c[0]).slice(0, tiny ? 3 : 24);
LLM.model = 'qwen3.5:4b'; CHATSTYLE.v = 'q'; LLM.noteIn = 'system'; LLM.sampleFor = { 'qwen3.5:4b': { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5, repeat_penalty: 1.0 } };
async function reply(a, text, note, hist, look) {
  const r = look ? await recall(s, cat, a, text, { turns: hist.length / 2 }) : null;
  const sys = chatSystem(s, cat, a, { where: 'by the well', turns: hist.length / 2, recall: look ? r.text : null });
  const t0 = Date.now(), out = await villagerReply(a, sys, hist.map(x => ({ ...x })), text, { note });
  return { reply: out, chars: sys.length, ms: Date.now() - t0, kept: r?.kept, moment: r?.moment };
}
const out = { planted: [], held: [] };
for (const [a, text, re, what] of planted) for (const look of [false, true]) {
  const r = await reply(a, text, '', [], look), control = what.startsWith('control');
  out.planted.push({ what, look, who: a.name, said: text, ...r, hit: re.test(r.reply), ok: control ? !re.test(r.reply) : re.test(r.reply) });
}
const extract = async line => { const was = LLM.model, sf = LLM.sampleFor; LLM.model = 'llama3.2:3b'; LLM.sampleFor = null;
  const o = await generate(PROMPTS.extractQuote(`X: ${line}`), { temperature: 0.1, max: 120 }); LLM.model = was; LLM.sampleFor = sf;
  const m = (o || '').match(/^\s*1[.)]\s*(.+)$/m); const c = m?.[1]?.trim(); return !c || /^none\b/i.test(c) ? null : c.replace(/^.*?=>\s*/, ''); };
const names = s.agents.filter(a => !a.gone).map(a => a.name.split(' ')[0]);
for (const [a, text, note = '', hist = []] of held) for (const look of [false, true]) {
  const r = await reply(a, text, note, hist, look), c = r.reply && r.reply !== '...' ? await extract(r.reply) : null;
  out.held.push({ look, who: a.name, said: text, ...r, claim: c, named: !!c && names.some(n => new RegExp(`\\b${n}\\b`).test(c)) });
}
const arm = look => { const p = out.planted.filter(x => x.look === look), h = out.held.filter(x => x.look === look), avg = (xs, f) => xs.reduce((t, x) => t + f(x), 0) / (xs.length || 1);
  return `${look ? 'lookup ' : 'as now '}: planted right ${p.filter(x => x.ok && !x.what.startsWith('control')).length}/${p.filter(x => !x.what.startsWith('control')).length}, controls clean ${p.filter(x => x.ok && x.what.startsWith('control')).length}/${p.filter(x => x.what.startsWith('control')).length} · ` +
    `prompt ${avg(h, x => x.chars).toFixed(0)} chars, ${(avg(h, x => x.ms) / 1000).toFixed(1)} s a reply · claims ${h.filter(x => x.claim).length}/${h.length}, naming someone ${h.filter(x => x.named).length}`; };
console.log(arm(false)); console.log(arm(true));
for (const x of out.planted) console.log(`  ${x.look ? 'L' : '-'} ${x.what.padEnd(22)} ${x.ok ? 'ok ' : 'NO '} ${x.reply.slice(0, 150)}${x.kept ? `  [${x.moment.join(',')}; ${x.kept.join(',')}]` : ''}`);
writeFileSync(`runs/fair/lookup/qwen-s${SEED}${tiny ? '-tiny' : ''}.json`, JSON.stringify(out, null, 1));
