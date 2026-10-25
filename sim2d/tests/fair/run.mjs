// The fair retest (PLAN.md): every variant on the tuning half (even), each model's best by the score fixed in PLAN.md, that one
// once on the held-out half (odd). Outputs kept in runs/fair/ for reading.  node tests/fair/run.mjs <rumours|goals|agreements> <model>
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
const { LLM, generate } = await import('../../src/llm.js');
const { BIRTH, PROMPTS, quoted, readAgreement } = await import('../../src/births.js');
const { readMind } = await import('../../src/minds.js');
const L = await import('./labels.mjs');
const [task, model] = process.argv.slice(2), dir = new URL('./', import.meta.url).pathname;
const cases = JSON.parse(readFileSync(dir + 'cases-raw.json', 'utf8')), more = JSON.parse(readFileSync(dir + 'goals-more.json', 'utf8'));
mkdirSync('runs/fair', { recursive: true });
// B: the model maker's recommended sampling (PLAN.md)
const SAMPLE = { 'llama3.2:3b': { temperature: 0.6, top_p: 0.9 }, 'qwen3.5:4b': { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5 },
  'qwen2.5:7b': { temperature: 0.7, top_p: 0.8, top_k: 20, repeat_penalty: 1.05 } };
// D: two worked examples of the answer's form, about made-up matters and people not in Ashwick
const EX = {
  rumours: `Two worked examples, about other people elsewhere:\n\nA conversation:\n1. Marta: I saw the ferryman sell the abbot's salt in the next valley.\n2. Jory: Did you, now? Who told you to look?\n` +
    `Answer:\n1. "I saw the ferryman sell the abbot's salt in the next valley" => Marta saw the ferryman sell the abbot's salt in the next valley.\n2. none\n\n` +
    `A conversation:\n1. Jory: I wonder if the weaver is cheating on the cloth.\n2. Marta: The weaver's loom broke at midsummer and he has woven nothing since.\n` +
    `Answer:\n1. none\n2. "The weaver's loom broke at midsummer and he has woven nothing since" => The weaver's loom broke at midsummer and he has woven nothing since.\n\nNow the real one.\n\n`,
  goals: `Two worked examples, about other people elsewhere:\nWhat Marta said: "I'll go to the ferryman at dawn and ask him what he saw on the river."\n` +
    `→ {"plan_quote": "I'll go to the ferryman at dawn and ask him what he saw", "aim": "ask the ferryman what he saw on the river", "needs_others": false, ...}\n` +
    `What Jory said: "I'll tell you one thing, the bread was stale. Do you think the baker cares?"\n→ {"plan_quote": "", "aim": "", "needs_others": false, ...}\n\nNow the real one.\n\n`,
  agreements: `Two worked examples, about other people elsewhere:\nTalk: Marta: Lend me your cart for the day and I'll pay you two coin. / Jory: Agreed, take it.\n` +
    `→ {"agreed": true, "offered_by": "Marta", "offer_words": "Lend me your cart for the day and I'll pay you two coin", "accept_words": "Agreed, take it", "giver": "Jory", "gives": "a task or a favour", "what": "the cart for a day", "in_return": "coin"}\n` +
    `Talk: Marta: The river is high again. / Jory: Aye, higher than last year.\n→ {"agreed": false, "offered_by": "Marta", "offer_words": "", "accept_words": "", "giver": "Marta", "gives": "nothing", "what": "", "in_return": "nothing"}\n\nNow the real one.\n\n`,
};
const numbered = d => d.split('\n').map((l, i) => `${i + 1}. ${l}`).join('\n');
const fmt = d => `\n\nAnswer with exactly ${d.split('\n').length} numbered lines and nothing else:\n` + d.split('\n').map((_, i) => `${i + 1}. "<the line's own words>" => <statement>   (or: ${i + 1}. none)`).join('\n');
const C_RUMOUR = d => [{ role: 'user', content: `<talk>\n${numbered(d)}\n</talk>\n\nFor each numbered line, copy the words that say something is true, then write it as one sentence naming who.\nWrite none for a line that says nothing is true.` + fmt(d) }];
const setVariant = v => { LLM.sample = v === 'B' ? SAMPLE[model] : null; LLM.free = v === 'C'; LLM.prefix = v === 'D' ? EX[task] : null; };
const halfOf = (arr, h) => arr.map((x, i) => ({ ...x, i })).filter(x => x.i % 2 === (h === 'odd' ? 1 : 0));
LLM.model = model;

// ── each task: run(variant, half) → { score, detail }, the outputs kept
async function rumours(v, h) {
  BIRTH.gist = false; const s = { kept: 0, keepN: 0, none: 0, noneN: 0, turned: 0, ms: 0 }, out = [];
  for (const c of halfOf(cases.rumours.map((x, k) => ({ ...x, lab: L.rumours[k] })), h)) {
    const names = [...new Set(c.d.split('\n').map(l => l.split(':')[0].trim()))], sim = { agents: names.map((name, id) => ({ id, name })), t: 0 };
    const prompt = v === 'C' ? C_RUMOUR(c.d) : (BIRTH.claimPrompt = 'plain', PROMPTS.extractQuote(c.d));
    const t0 = Date.now(), raw = await generate(prompt, { temperature: 0.1, max: 120 * 4, seed: 1 }), x = await quoted(sim, { dialogue: c.d }, raw, []); s.ms += Date.now() - t0;
    c.lab.forEach((lab, j) => { const said = x.lines.filter(l => l.line === j + 1 && !/^none\.?$/i.test(l.claim.trim())).map(l => l.claim).join(' / ');
      if (lab.none) { s.noneN++; if (!said) s.none++; }
      else if (lab.keep) { s.keepN++; if (said && lab.keep.every(w => said.toLowerCase().includes(w.toLowerCase()))) s.kept++; if (said && lab.bad && new RegExp(lab.bad, 'i').test(said)) s.turned++; }
      out.push({ talk: c.i, line: j + 1, said }); });
  }
  return { score: s.kept + s.none - s.turned, detail: `details kept ${s.kept}/${s.keepN}, trivial left none ${s.none}/${s.noneN}, turned ${s.turned}, ${(s.ms / 1000 / Math.max(1, out.length / 4)).toFixed(1)} s a talk`, out };
}
async function goals(v, h) {
  const all = [...cases.goals.map((g, k) => ({ ...g, want: L.goals[k] })), ...more.map((g, k) => ({ ...g, want: L.goalsMore[k] }))];
  const names = [...new Set(all.map(g => g.who))], s = { hit: 0, plans: 0, falseN: 0, non: 0, ms: 0 }, out = [];
  for (const c of halfOf(all, h)) {
    const t0 = Date.now(), r = await readMind(c.who, c.lines, { names, seed: 1 }); s.ms += Date.now() - t0;
    const aim = r?.aim || null;
    if (c.want === true) { s.plans++; if (aim) s.hit++; } else if (c.want === false) { s.non++; if (aim) s.falseN++; }
    out.push({ i: c.i, who: c.who, want: c.want, aim, quote: r?.quote });
  }
  return { score: s.hit - s.falseN, detail: `plans caught ${s.hit}/${s.plans}, false plans ${s.falseN}/${s.non}, ${(s.ms / 1000 / Math.max(1, out.length)).toFixed(1)} s a read`, out };
}
const talkOf = d => { const names = [...new Set(d.split('\n').map(l => l.split(':')[0].trim()))].slice(0, 2), agents = [];
  const ids = names.map(n => n === 'Stranger' ? 'player' : (agents.push({ id: agents.length, name: n }), agents.length - 1));
  return { sim: { agents, t: 0 }, rec: { a: ids[0], b: ids[1] ?? 'player', dialogue: d } }; };
async function agreements(v, h) {
  BIRTH.agreeModel = model;
  const runs = {}, runOf = f => runs[f] ||= JSON.parse(readFileSync(`runs/${f}.json`, 'utf8'));
  const flagged = L.flagged.map(x => { const t = runOf(x.run).talks.find(t => t.t === x.t && t.dialogue && (t.agreement || t.agreementUnsaid));
    return { d: t.agreeText ? [t.agreeText.before, t.agreeText.now].filter(Boolean).join('\n') : t.dialogue, want: x.want }; });
  const all = [...cases.agreements.map((a, k) => ({ d: a.d, want: L.agreements[k] })), ...flagged];
  const s = { right: 0, pos: 0, falseN: 0, neg: 0, ms: 0 }, out = [];
  for (const c of halfOf(all, h)) {
    if (c.want === 'E') { out.push({ i: c.i, want: 'E' }); continue; }
    const { sim, rec } = talkOf(c.d), t0 = Date.now(), r = await readAgreement(sim, rec, { seed: 1 }); s.ms += Date.now() - t0;
    const got = r ? [r.gives, r.in_return].filter(x => x !== 'nothing') : [];
    if (c.want) { s.pos++; if (r && c.want.split('|').some(w => got.includes(w))) s.right++; } else { s.neg++; if (r) s.falseN++; }
    out.push({ i: c.i, want: c.want, got: r ? `${r.gives} for ${r.in_return} · "${r.words}"` : null });
  }
  return { score: s.right - s.falseN, detail: `agreements read right ${s.right}/${s.pos}, false agreements ${s.falseN}/${s.neg}, ${(s.ms / 1000 / Math.max(1, s.pos + s.neg)).toFixed(1)} s a talk`, out };
}
const TASK = { rumours, goals, agreements }[task];
const res = {};
for (const v of 'ABCD') { setVariant(v); res[v] = await TASK(v, 'even'); console.log(`tune  ${model} ${task} ${v}: score ${res[v].score} · ${res[v].detail}`); }
const best = Object.keys(res).sort((a, b) => res[b].score - res[a].score || 'ABCD'.indexOf(a) - 'ABCD'.indexOf(b))[0];
setVariant(best); const held = await TASK(best, 'odd');
console.log(`HELD-OUT ${model} ${task} ${best}: score ${held.score} · ${held.detail}`);
writeFileSync(`runs/fair/${task}.${model.replace(/[:/]/g, '_')}.json`, JSON.stringify({ tune: Object.fromEntries(Object.entries(res).map(([k, x]) => [k, { score: x.score, detail: x.detail, out: x.out }])), best, held }, null, 1));
