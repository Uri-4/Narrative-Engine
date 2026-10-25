// The line and the claim form in one call (PLAN.md): each meeting's talk written plain and bundled by the same model; the sim's
// extractor run on both; the bundled form against it. node tests/fair/bundle.mjs <model> [--tiny] [--seed=11]
import { writeFileSync, mkdirSync } from 'fs';
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { LLM, generate } = await import(R + 'llm.js'); const { PROMPTS, person, first, BIRTH } = await import(R + 'births.js');
const { Catalogue } = await import(R + 'catalogue.js'); const { MIND } = await import(R + 'minds.js'); const { makeRng } = await import(R + 'rng.js');
const model = process.argv[2], tiny = process.argv.includes('--tiny'), seed = +(process.argv.find(a => a.startsWith('--seed='))?.slice(7) || 11);
MIND.on = true; mkdirSync('runs/fair/bundle', { recursive: true });
const s = new Sim({ seed, scenario: LORE_RICH }), cat = new Catalogue(s); while (s.t < 600) s.step();
const rng = makeRng(seed * 7 + 1), adults = s.agents.filter(a => !a.gone && a.role !== 'child'), topics = s.topics;   // (the open question too: seed 11 has no other at minute 600, and most talk is on it)
const meetings = Array.from({ length: tiny ? 3 : 24 }, () => { const A = adults[rng.int(adults.length)]; let B; do B = adults[rng.int(adults.length)]; while (B === A);
  return { A, B, topic: topics[rng.int(topics.length)], kind: ['street', 'tavern', 'sought', 'smithy'][rng.int(4)] }; });
const SAMPLE = /qwen3/.test(model) ? { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5, repeat_penalty: 1.0 } : null;
const who_ = i => person(s, i), names = adults.map(first);
const FORM = { type: 'object', properties: { lines: { type: 'array', items: { type: 'object', properties: {
  speaker: { type: 'string' }, words: { type: 'string' },
  kind: { type: 'string', enum: ['news of something that happened', 'an accusation or suspicion', 'a plan of their own', 'a feeling or worry', 'a question', 'nothing new'] },
  about: { type: 'string', enum: [...names, 'the lord', 'the steward', 'the village', 'no one'] },
  stance: { type: 'string', enum: ['speaks well of them', 'speaks ill of them', 'neither'] },
  sure: { type: 'string', enum: ['saw it', 'heard it', 'suspects it', 'not said'] },
  statement: { type: 'string' } }, required: ['speaker', 'words', 'kind', 'about', 'stance', 'sure', 'statement'] } } }, required: ['lines'] };
const FORMTEXT = `\n\nAnswer as JSON: "lines", one entry per line, in order. For each: "speaker" (their first name), "words" (what they say, spoken words only), ` +
  `and the line's form: "kind" (what the line is), "about" (whom it is about, a name from the village, or "no one"), "stance" (toward them), "sure" ` +
  `(how the speaker knows it), "statement" (what the line says is true, as one short plain sentence, or "none").`;
const parse = (out, A, B) => (out || '').split('\n').map(l => l.replace(/^\*+|\*+(?=:)/g, '').trim().match(/^([^:]{1,40}):\s*(.+)$/)).filter(m => m && [A, B].some(p => m[1].trim().toLowerCase().startsWith(first(p).toLowerCase())))
  .map(m => `${first([A, B].find(p => m[1].trim().toLowerCase().startsWith(first(p).toLowerCase())))}: ${m[2].replace(/\([^)]*\)|\*[^*]*\*/g, ' ').replace(/^["“]|["”]$/g, '').replace(/\s+/g, ' ').trim()}`).slice(0, 6);
async function extract(lines) {   // the sim's extractor, as the sim runs it (the 3B, quoted, plain claim prompt)
  const was = LLM.model; LLM.model = 'llama3.2:3b'; LLM.sampleFor = null;
  const out = await generate(PROMPTS.extractQuote(lines.join('\n')), { temperature: 0.1, max: 120 * lines.length });
  LLM.model = was;
  return lines.map((_, i) => { const m = (out || '').match(new RegExp(`^\\s*${i + 1}[.)]\\s*(.+)$`, 'm')); const x = m?.[1]?.trim() || 'none';
    return /^none\b/i.test(x) ? null : x.replace(/^.*?=>\s*/, ''); });
}
const res = [];
for (const [k, m] of meetings.entries()) {
  const msgs = PROMPTS.dialogue(s, m.A, m.B, m.topic, m.kind, who_);
  LLM.model = model; LLM.sampleFor = SAMPLE ? { [model]: SAMPLE } : null;
  let t0 = Date.now();
  const plain = parse(await generate(msgs, { temperature: 0.9, max: 80 * BIRTH.lines }), m.A, m.B), tp = Date.now() - t0;
  t0 = Date.now();
  const b = await generate([msgs[0], { ...msgs[1], content: msgs[1].content + FORMTEXT }], { format: FORM, temperature: 0.9, max: 220 * BIRTH.lines });
  const tb = Date.now() - t0;
  const blines = (b?.lines || []).slice(0, 6).map(l => ({ ...l, line: `${l.speaker}: ${String(l.words).replace(/\s+/g, ' ').trim()}` }));
  const xp = plain.length ? await extract(plain) : [], xb = blines.length ? await extract(blines.map(l => l.line)) : [];
  res.push({ k, a: m.A.name, b: m.B.name, topic: m.topic.label || m.topic.question, plain, bundled: blines, xPlain: xp, xBundled: xb, msPlain: tp, msBundled: tb });
  console.log(`${k}: plain ${plain.length} lines ${xp.filter(Boolean).length} claims · bundled ${blines.length} lines ${xb.filter(Boolean).length} claims, form ${blines.filter(l => !/^none\b/i.test(l.statement)).length} statements`);
}
const words = ls => ls.length ? ls.reduce((s, l) => s + l.split(/\s+/).length - 1, 0) / ls.length : 0, all = k => res.flatMap(r => k === 'p' ? r.plain : r.bundled.map(l => l.line));
const agree = res.flatMap(r => r.bundled.map((l, i) => [!/^none\b/i.test(l.statement), !!r.xBundled[i]]));
console.log(`\n${model} (seed ${seed}, ${res.length} talks)
lines: plain ${all('p').length}, ${words(all('p')).toFixed(1)} words, distinct ${new Set(all('p')).size} · bundled ${all('b').length}, ${words(all('b')).toFixed(1)} words, distinct ${new Set(all('b')).size}
the sim's extractor finds: on plain ${res.reduce((s, r) => s + r.xPlain.filter(Boolean).length, 0)} claims, on bundled ${res.reduce((s, r) => s + r.xBundled.filter(Boolean).length, 0)}
the form against the extractor, line by line: both a claim ${agree.filter(([f, x]) => f && x).length}, both none ${agree.filter(([f, x]) => !f && !x).length}, form only ${agree.filter(([f, x]) => f && !x).length}, extractor only ${agree.filter(([f, x]) => !f && x).length}
seconds a talk: plain ${(res.reduce((s, r) => s + r.msPlain, 0) / res.length / 1000).toFixed(1)}, bundled ${(res.reduce((s, r) => s + r.msBundled, 0) / res.length / 1000).toFixed(1)}`);
writeFileSync(`runs/fair/bundle/${model.replace(/[:/]/g, '_')}-s${seed}${tiny ? '-tiny' : ''}.json`, JSON.stringify(res, null, 1));
