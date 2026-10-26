// The line and the claim form in one call (PLAN.md): each meeting's talk written plain and bundled by the same model; the sim's
// extractor run on both; the bundled form against it. node tests/fair/bundle.mjs <model> [--tiny] [--seed=11]
import { writeFileSync, mkdirSync } from 'fs';
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { LLM, generate } = await import(R + 'llm.js'); const { PROMPTS, person, first, BIRTH } = await import(R + 'births.js');
const { Catalogue } = await import(R + 'catalogue.js'); const { MIND } = await import(R + 'minds.js'); const { makeRng } = await import(R + 'rng.js');
const model = process.argv[2], tiny = process.argv.includes('--tiny'), seed = +(process.argv.find(a => a.startsWith('--seed='))?.slice(7) || 11);
const { readFileSync } = await import('fs'), formArg = process.argv.find(a => a.startsWith('--form='))?.slice(7), noPlain = process.argv.includes('--no-plain');
const F = formArg ? JSON.parse(readFileSync(formArg, 'utf8')) : null;   // (tests/fair/forms: a round of the 4B's form)
MIND.on = true; mkdirSync('runs/fair/bundle', { recursive: true });
const s = new Sim({ seed, scenario: LORE_RICH }), cat = new Catalogue(s); while (s.t < 600) s.step();
const rng = makeRng(seed * 7 + 1), adults = s.agents.filter(a => !a.gone && a.role !== 'child'), topics = s.topics;   // (the open question too: seed 11 has no other at minute 600, and most talk is on it)
const meetings = Array.from({ length: tiny ? 3 : 24 }, () => { const A = adults[rng.int(adults.length)]; let B; do B = adults[rng.int(adults.length)]; while (B === A);
  return { A, B, topic: topics[rng.int(topics.length)], kind: ['street', 'tavern', 'sought', 'smithy'][rng.int(4)] }; });
const SAMPLE = /qwen3/.test(model) ? { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5, repeat_penalty: 1.0 } : null;
const who_ = i => person(s, i), names = adults.map(first);
const aboutList = F?.aboutRoles ? adults.map(a => `${first(a)} (${a.role === 'farmer' ? 'farmer' : a.role})`) : names;
// (F.ids, Uri 26 Oct: the form is given the speaker's ID and those present, and picks an ID, not a name) speaker: one of the two
// present; about: a villager's ID; mapped back to first names after
const trade = a => a.role === 'farmer' ? 'farmer' : a.role, idText = a => `${a.id} = ${first(a)} (${trade(a)})`;
const byId = Object.fromEntries(adults.map(a => [String(a.id), a]));
const FIELDS = { speaker: { type: 'string' }, words: { type: 'string' },
  kind: { type: 'string', enum: F?.kinds || ['news of something that happened', 'an accusation or suspicion', 'a plan of their own', 'a feeling or worry', 'a question', 'nothing new'] },
  about: { type: 'string', enum: [...aboutList, 'the lord', 'the steward', 'the village', 'no one'] },
  stance: { type: 'string', enum: ['speaks well of them', 'speaks ill of them', 'neither'] },
  sure: { type: 'string', enum: ['saw it', 'heard it', 'suspects it', 'not said'] },
  statement: { type: 'string' }, quote: { type: 'string' } };
const ORDER = F?.order || ['speaker', 'words', 'kind', 'about', 'stance', 'sure', 'statement'];
const formOf = (A, B) => { const f = F?.ids ? { ...FIELDS, speaker: { type: 'string', enum: [String(A.id), String(B.id)] }, ...(F.ids === 'speaker' ? {} : { about: { type: 'string', enum: [...adults.map(a => String(a.id)), 'the village', 'no one'] } }) } : FIELDS;   // (ids 'speaker': the speaker by ID, about by name)
  return { type: 'object', properties: { lines: { type: 'array', items: { type: 'object', properties: Object.fromEntries(ORDER.map(k => [k, f[k]])), required: ORDER } } }, required: ['lines'] }; };
const idsText = (A, B) => F?.ids ? `\nThose talking, by ID: ${idText(A)}; ${idText(B)}.` + (F.ids === 'speaker' ? '' : `\nThe village, by ID: ${adults.map(idText).join('; ')}.`) : '';
// (F.quote, round 9) the claim as the line's own words: copied by the model, checked to be in the line, put in the third person by code
// ("I" the speaker, "you" the other), as births.js quoted puts the extractor's quotes; not in the line or "none": none
const third = (q, who, other) => q.replace(/\bI'm\b/gi, `${who} is`).replace(/\bI've\b/gi, `${who} has`).replace(/\bI'll\b/gi, `${who} will`).replace(/\bI'd\b/gi, `${who} would`)
  .replace(/\bI\b/g, who).replace(/\b(my|My)\b/g, `${who}'s`).replace(/\bme\b/g, who).replace(/\b(you|You)\b/g, other).replace(/\b(your|Your)\b/g, `${other}'s`);
const norm = t => String(t || '').toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
const fromQuote = (l, A, B) => { const q = String(l.quote || '').replace(/^["“]|["”]$/g, '').trim(), who = l.speaker, other = [A, B].map(first).find(n => n !== who) || 'the other';
  return !q || /^none\b/i.test(q) || !norm(l.words).includes(norm(q)) ? 'none' : third(q, who, other); };
const fromIds = l => F?.ids ? { ...l, speaker: byId[l.speaker] ? first(byId[l.speaker]) : l.speaker, speakerId: l.speaker,
  ...(F.ids === 'speaker' ? {} : { aboutId: l.about, about: byId[l.about] ? `${first(byId[l.about])} (${trade(byId[l.about])})` : l.about }) } : l;
const FORMTEXT0 = `\n\nAnswer as JSON: "lines", one entry per line, in order. For each: "speaker" (their first name), "words" (what they say, spoken words only), ` +
  `and the line's form: "kind" (what the line is), "about" (whom it is about, a name from the village, or "no one"), "stance" (toward them), "sure" ` +
  `(how the speaker knows it), "statement" (what the line says is true, as one short plain sentence, or "none").`;
const FORMTEXT = F?.text ?? FORMTEXT0;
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
  const plain = noPlain ? [] : parse(await generate(msgs, { temperature: 0.9, max: 80 * BIRTH.lines }), m.A, m.B), tp = Date.now() - t0;
  t0 = Date.now();
  const b = await generate([msgs[0], { ...msgs[1], content: msgs[1].content + FORMTEXT + idsText(m.A, m.B) }], { format: formOf(m.A, m.B), temperature: F?.temperature ?? 0.9, max: 220 * BIRTH.lines });
  const tb = Date.now() - t0;
  const blines = (b?.lines || []).slice(0, 6).map(fromIds).map(l => F?.quote ? { ...l, statement: fromQuote(l, m.A, m.B) } : l).map(l => ({ ...l, line: `${l.speaker}: ${String(l.words).replace(/\s+/g, ' ').trim()}` }));
  const xp = plain.length ? await extract(plain) : [], xb = blines.length ? await extract(blines.map(l => l.line)) : [];
  res.push({ k, a: m.A.name, b: m.B.name, topic: m.topic.label || m.topic.question, plain, bundled: blines, xPlain: xp, xBundled: xb, msPlain: tp, msBundled: tb });
  console.log(`${k}: plain ${plain.length} lines ${xp.filter(Boolean).length} claims · bundled ${blines.length} lines ${xb.filter(Boolean).length} claims, form ${blines.filter(l => !/^none\b/i.test(l.statement)).length} statements`);
}
const words = ls => ls.length ? ls.reduce((s, l) => s + l.split(/\s+/).length - 1, 0) / ls.length : 0, all = k => res.flatMap(r => k === 'p' ? r.plain : r.bundled.map(l => l.line));
const agree = res.flatMap(r => r.bundled.map((l, i) => [!/^none\b/i.test(l.statement), !!r.xBundled[i]]));
// (PLAN.md: the choosing score) agree - the extractor's claims the form left none - "about" tags naming no one the line or statement mentions
const roleOf = n => adults.find(a => first(a) === n)?.role;
const aboutOk = l => { const a = String(l.about).replace(/ \(.*\)$/, ''), t = `${l.words} ${l.statement}`;
  if (a === 'no one' || a === 'the village') return true;
  if (/^the (lord|steward)$/.test(a)) { const r = a.slice(4), who = adults.find(x => x.role === r); return new RegExp(`\\b${r}\\b`, 'i').test(t) || (!!who && new RegExp(`\\b${first(who)}\\b`).test(t)); }
  const r = roleOf(a); return new RegExp(`\\b${a}\\b`).test(t) || (!!r && r !== 'farmer' && new RegExp(`\\b${r === 'tavernkeeper' ? 'ale' : r}`, 'i').test(t)); };
const lines = res.flatMap(r => r.bundled), badAbout = lines.filter(l => !aboutOk(l)).length;
const scoreN = agree.filter(([f, x]) => f === x).length - agree.filter(([f, x]) => !f && x).length - badAbout;
console.log(`\n${model} (seed ${seed}, ${res.length} talks)
lines: plain ${all('p').length}, ${words(all('p')).toFixed(1)} words, distinct ${new Set(all('p')).size} · bundled ${all('b').length}, ${words(all('b')).toFixed(1)} words, distinct ${new Set(all('b')).size}
the sim's extractor finds: on plain ${res.reduce((s, r) => s + r.xPlain.filter(Boolean).length, 0)} claims, on bundled ${res.reduce((s, r) => s + r.xBundled.filter(Boolean).length, 0)}
the form against the extractor, line by line: both a claim ${agree.filter(([f, x]) => f && x).length}, both none ${agree.filter(([f, x]) => !f && !x).length}, form only ${agree.filter(([f, x]) => f && !x).length}, extractor only ${agree.filter(([f, x]) => !f && x).length}
seconds a talk: plain ${(res.reduce((s, r) => s + r.msPlain, 0) / res.length / 1000).toFixed(1)}, bundled ${(res.reduce((s, r) => s + r.msBundled, 0) / res.length / 1000).toFixed(1)}
"about" naming no one the line mentions: ${badAbout} of ${lines.length} · kinds: ${JSON.stringify(lines.reduce((m, l) => (m[l.kind] = (m[l.kind] || 0) + 1, m), {}))}
SCORE (PLAN.md) ${scoreN}${formArg ? ` · form ${formArg}` : ''}`);
writeFileSync(`runs/fair/bundle/${model.replace(/[:/]/g, '_')}-s${seed}${formArg ? '-' + formArg.split('/').pop().replace('.json', '') : ''}${tiny ? '-tiny' : ''}.json`, JSON.stringify(res, null, 1));
