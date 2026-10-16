// Score extractor variants on hand-marked conversations: recall of interesting items, junk, LLM calls, time.
import { NAMES } from '../../src/village.js'; NAMES.style = 'old';   // recorded conversations use the old names
import { Sim } from '../../src/sim.js';
import { SCENARIO } from '../../src/scenario.js';
import { Catalogue } from '../../src/catalogue.js';
import { BIRTH, PROMPTS, EXTRACT, SIDE } from '../../src/births.js';
import { generate } from '../../src/llm.js';
import { readFileSync, writeFileSync } from 'fs';
const DIR = new URL('./', import.meta.url).pathname;
const truth = JSON.parse(readFileSync(DIR + 'truth.json'));
const convs = JSON.parse(readFileSync(DIR + 'dialogues.json'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const COOL = Number(process.env.COOL || 300);
// the three conversations pasted earlier, in village 1
convs.push(
  { id: 'paste_cousin', seed: 1, day: 3, names: ['Joan', 'Simon'], topic: 'blight', dialogue: "Joan: Lord Garen's men took our seed grain, I'm sure of it! And with their greedy hands, there's no way the harvest would've been so poor.\nSimon: I know what you mean about the grain, but I think it's those strangers on the east road. They came in with sickness and blight, leaving nothing for us.\nJoan: Strangers, indeed! The Church says it's a curse from heaven, punishment for our sinfulness. But I'll wager Lord Garen's men did this to us on purpose.\nSimon: Lord Garen can't be so cruel, Joan. He's our lord and he provides for us. It's those wicked strangers who brought the blight and stole our livelihoods.\nJoan: But what about all the promises made to us, all the oaths sworn? The Lord would not forsake his people so callously!\nSimon: If it was God's wrath, why did they take from our own folk first? My cousin's son went missing while hunting near the road, and I'm starting to think it's more than just bad luck." },
  { id: 'paste_visions', seed: 1, day: 3, names: ['Maud', 'Tom'], topic: 'garen', dialogue: "Maud: Lord Garen sold our grain to the bandits, I know it.\nTom: Lord Garen has always helped us with the harvest, surely he would not betray us now?\nMaud: Betrayal is what Lord Garen is good at, a master of deceit, just like Father said.\nTom: Father... he was troubled with the visions before he passed away, perhaps his words were wrong?\nMaud: The visions? You mean those false prophecies he spoke in the last days? Ha! Lord Garen's wisdom far surpasses that of any blind man.\nTom: Maud, I fear we are in danger, not from bandits alone... but from our own doubts and fears." },
  { id: 'paste_soldiers', seed: 1, day: 3, names: ['Mary', 'Isolde'], topic: 'garen', dialogue: "Mary: Lord Garen is the blessin' of Ashwick, He would never take from his own people.\nIsolde: I've seen him take from anyone he pleases, and now our fields lie barren because of it.\nMary: But we should pray for His forgiveness, not spread malice like some folk do.\nIsolde: Pray? For what? When Lord Garen's men steal from us, that's the prayer I'd rather say, to the Almighty in my own name.\nMary: Isolde, have you forgotten our Lord's teachings about charity and kindness?\nIsolde: Charitable to those who hold power over us? No, I think our grain went to feed his soldiers, not the poor of Ashwick." });

const villages = new Map();
function village(seed, day) {
  const k = seed + ':' + day;
  if (!villages.has(k)) {
    const sim = new Sim({ seed, scenario: SCENARIO, only: ['evidence'] }); const cat = new Catalogue(sim);
    while (sim.t < day * 1440) sim.step();
    villages.set(k, { sim, cat });
  }
  return villages.get(k);
}
// same not-a-claim rules as the pipeline
function notClaim(text) {
  return text.endsWith('?') || text.split(/\s+/).length < 3 || /^(if|unless|whether)\b/i.test(text) || /^(i|i'm|i've|i'd|i'll|my|me)\b/i.test(text)
    || /^(maybe|perhaps|possibly|what if|i wonder)\b/i.test(text) || /^(they|them|he|she|it|we|someone|everyone|this|that|there)\b/i.test(text);
}
const matches = (text, spec) => spec.split('&').every(group => group.split('|').some(w => text.toLowerCase().includes(w.toLowerCase())));

// the subject check (V10): no named subject → dropped; a pronoun opening → the subject in its place
const PRON = /^(he|she|they|it|him|her|them|his|their|its|someone|everyone|none|nobody|unknown|n\/a)$/i;
function subject(about, claim) {
  about = (about || '').trim(); claim = (claim || '').trim();
  if (!claim || /^none\.?$/i.test(claim) || !about || PRON.test(about)) return null;
  return claim.replace(/^(he|she|they|it)\b/i, about.charAt(0).toUpperCase() + about.slice(1));
}

let calls = 0;
const LSEED = Number(process.env.LSEED || 1), TEMP = Number(process.env.TEMP ?? 0.1);
const llm = async (messages, o) => { calls++; const r = await generate(messages, { temperature: TEMP, seed: LSEED, model: process.env.MODEL, ...o }); await sleep(COOL); return r; };
const BIG = { ...EXTRACT, properties: { claims: { ...EXTRACT.properties.claims, maxItems: 6 } } };
const LINE = { type: 'object', properties: { found: { type: 'boolean' }, claim: { type: 'string' } }, required: ['found', 'claim'] };

const VARIANTS = {
  'V1 current (examples + side)': async (sim, cat, A, B, d) => {
    BIRTH.examples = true;
    const x = await llm(PROMPTS.extract(sim, cat, A, B, d), { format: EXTRACT }), s = await llm(PROMPTS.side(cat, d), { format: SIDE });
    return [...(x?.claims || []).map(c => c.claim), ...(s?.found ? [s.claim] : [])];
  },
  'V2 no examples (+ side)': async (sim, cat, A, B, d) => {
    BIRTH.examples = false;
    const x = await llm(PROMPTS.extract(sim, cat, A, B, d), { format: EXTRACT }), s = await llm(PROMPTS.side(cat, d), { format: SIDE });
    BIRTH.examples = true;
    return [...(x?.claims || []).map(c => c.claim), ...(s?.found ? [s.claim] : [])];
  },
  'V3 main question only': async (sim, cat, A, B, d) => {
    const x = await llm(PROMPTS.extract(sim, cat, A, B, d), { format: EXTRACT });
    return (x?.claims || []).map(c => c.claim);
  },
  'V4 up to 6 claims (+ side)': async (sim, cat, A, B, d) => {
    const m = PROMPTS.extract(sim, cat, A, B, d); m[0].content = m[0].content.replace('Up to 3.', 'Up to 6.');
    const x = await llm(m, { format: BIG }), s = await llm(PROMPTS.side(cat, d), { format: SIDE });
    return [...(x?.claims || []).map(c => c.claim), ...(s?.found ? [s.claim] : [])];
  },
  'V5 one question per line': async (sim, cat, A, B, d) => {
    const out = [];
    for (const line of d.split('\n')) {
      const r = await llm([{ role: 'user', content: `A conversation in a medieval village:\n${d}\n\nLook only at this line:\n${line}\n\n` +
        `Does this line assert something specific about the world: who did what, what happened, what someone is like, something seen, or what will happen? ` +
        `If yes: found = true, claim = that assertion as one short plain statement in the third person, keeping its particular details (names, places, objects). ` +
        `If the line only asks, wishes, prays, or gives advice: found = false.` }], { format: LINE });
      if (r?.found && r.claim?.trim()) out.push(r.claim);
    }
    return out;
  },
  'V6 quote, then rewrite (+ side)': async (sim, cat, A, B, d) => {
    const Q = { type: 'object', properties: { quotes: { type: 'array', maxItems: 10, items: { type: 'string' } } }, required: ['quotes'] };
    const q = await llm([{ role: 'user', content: `A conversation in a medieval village:\n${d}\n\n` +
      `Copy out, word for word, every sentence or part of a sentence that states a fact, an accusation, something someone saw, a rumour, ` +
      `or what someone is like. Skip questions, prayers, wishes and advice. Up to 10, in the order they were said.` }], { format: Q });
    const quotes = (q?.quotes || []).filter(Boolean);
    if (!quotes.length) return [];
    const R = { type: 'object', properties: { claims: { type: 'array', items: { type: 'string' } } }, required: ['claims'] };
    const r = await llm([{ role: 'user', content: `Conversation:\n${d}\n\nRewrite each quote below as one short plain statement in the third person, ` +
      `naming who or what it is about (not "he" or "they"), and keeping every particular detail: names, places, times, objects. One per quote, same order.\n\n` +
      quotes.map((x, i) => `${i + 1}. ${x}`).join('\n') }], { format: R });
    const s = await llm(PROMPTS.side(cat, d), { format: SIDE });
    return [...(r?.claims || []), ...(s?.found ? [s.claim] : [])];
  },
  'V7 per speaker': async (sim, cat, A, B, d) => {
    const BIG4 = { ...EXTRACT, properties: { claims: { ...EXTRACT.properties.claims, maxItems: 4 } } };
    const out = [];
    for (const P of [A, B]) {
      const fn = P.name.split(' ')[0];
      const x = await llm([{ role: 'user', content: `A conversation in a medieval village:\n${d}\n\n` +
        `List what ${fn} asserted as true in this conversation (only ${fn}'s own lines): accusations, things seen, things that happened, ` +
        `what someone is like, what will happen. Up to 4. Each as one short plain statement in the third person, naming who or what it is about, ` +
        `and keeping every particular detail: names, places, times, objects. Skip questions, prayers, wishes and advice. ` +
        `For each also give who = "${fn}", topic = "new", lean = 0, grew_from = "none".` }], { format: BIG4 });
      out.push(...(x?.claims || []).map(c => c.claim));
    }
    return out;
  },
  'V8 every line, one call (+ side)': async (sim, cat, A, B, d) => {
    const lines = d.split('\n');
    const PL = { type: 'object', properties: { lines: { type: 'array', items: { type: 'object', properties: { line: { type: 'integer' }, claim: { type: 'string' } }, required: ['line', 'claim'] } } }, required: ['lines'] };
    const x = await llm([{ role: 'user', content: `A conversation in a medieval village, line by line:\n${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}\n\n` +
      `For EVERY line, give the main thing it asserts as true (an accusation, something seen, something that happened, what someone is like, ` +
      `or what will happen), as one short plain statement in the third person. Name who or what it is about (not "he" or "they") and keep every ` +
      `particular detail: names, places, times, objects. If a line only asks, prays, wishes or advises, write "none" for it.` }], { format: PL });
    const s = await llm(PROMPTS.side(cat, d), { format: SIDE });
    return [...(x?.lines || []).map(l => l.claim).filter(c => c && !/^none\.?$/i.test(c.trim())), ...(s?.found ? [s.claim] : [])];
  },
  // V8 plus a subject field: who or what the claim is about, named. A claim with no named subject is dropped; one that
  // opens on a pronoun gets the subject put in its place.
  'V10 every line + subject (+ side)': async (sim, cat, A, B, d) => {
    const lines = d.split('\n');
    const PL = { type: 'object', properties: { lines: { type: 'array', items: { type: 'object', properties: { line: { type: 'integer' }, about: { type: 'string' }, claim: { type: 'string' } }, required: ['line', 'about', 'claim'] } } }, required: ['lines'] };
    const x = await llm([{ role: 'user', content: `A conversation in a medieval village, line by line:\n${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}\n\n` +
      `For EVERY line, give the main thing it asserts as true (an accusation, something seen, something that happened, what someone is like, ` +
      `or what will happen), as one short plain statement in the third person. First say who or what it is about, by name ("Tom", "the miller", ` +
      `"the traders", "the well"), then the statement, naming them (not "he" or "they") and keeping every particular detail: names, places, times, objects. ` +
      `If a line only asks, prays, wishes or advises, write "none" for both.` }], { format: PL });
    const s = await llm(PROMPTS.side(cat, d), { format: SIDE });
    return [...(x?.lines || []).map(l => subject(l.about, l.claim)).filter(Boolean), ...(s?.found ? [s.claim] : [])];
  },
  // 16 Oct: the schema-bound call against plain numbered lines (the pipeline since then), no side call either way
  'V11 every line, schema': async (sim, cat, A, B, d) => {
    const lines = d.split('\n');
    const PL = { type: 'object', properties: { lines: { type: 'array', items: { type: 'object', properties: { line: { type: 'integer' }, claim: { type: 'string' } }, required: ['line', 'claim'] } } }, required: ['lines'] };
    const x = await llm([{ role: 'user', content: `A conversation in a medieval village, line by line:\n${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}\n\n` +
      `For EVERY line, give the main thing it asserts as true (an accusation, something seen, something that happened, what someone is like, ` +
      `or what will happen), as one short plain statement in the third person. Name who or what it is about (not "he" or "they") and keep every ` +
      `particular detail: names, places, times, objects. If a line only asks, prays, wishes or advises, write "none" for it.` }], { format: PL });
    return (x?.lines || []).map(l => l.claim).filter(c => c && !/^none\.?$/i.test(c.trim()));
  },
  'V12 every line, numbered text': async (sim, cat, A, B, d) => {
    const n = d.split('\n').length;
    const t = await llm(PROMPTS.extract(sim, cat, A, B, d), { max: 60 * n });
    return [...(t || '').matchAll(/^\s*(\d+)[.)]\s*(.+)$/gm)].filter(m => +m[1] >= 1 && +m[1] <= n).map(m => m[2].trim()).filter(c => !/^none\.?$/i.test(c) && !/^<.*>$/.test(c));
  },
  'V9 every line + topic & lean (+ side)': async (sim, cat, A, B, d) => {
    const lines = d.split('\n');
    const ids = sim.topics.map(t => t.id);
    const PL = { type: 'object', properties: { lines: { type: 'array', items: { type: 'object', properties: {
      line: { type: 'integer' }, claim: { type: 'string' }, topic: { type: 'string', enum: [...ids, 'new'] }, lean: { type: 'number' } },
      required: ['line', 'claim', 'topic', 'lean'] } } }, required: ['lines'] };
    const topics = sim.topics.map(t => `${t.id} = ${t.label}` + (t.born ? '' : ` (lean -1 = toward "${t.axis[0]}", +1 = toward "${t.axis[1]}"; these are scale labels, not things anyone said)`)).join('\n');
    const x = await llm([{ role: 'user', content: `A conversation in a medieval village, line by line:\n${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}\n\n` +
      `For EVERY line, give the main thing it asserts as true (an accusation, something seen, something that happened, what someone is like, ` +
      `or what will happen), as one short plain statement in the third person. Name who or what it is about (not "he" or "they") and keep every ` +
      `particular detail: names, places, times, objects. If a line only asks, prays, wishes or advises, write "none" for it.\n` +
      `Also give its topic (one of the ids below, or "new" if it is about something else) and its lean on that topic's scale from -1 to 1 (0 if new).\n\nTopics:\n${topics}` }], { format: PL });
    const s = await llm(PROMPTS.side(cat, d), { format: SIDE });
    return [...(x?.lines || []).map(l => l.claim).filter(c => c && !/^none\.?$/i.test(c.trim())), ...(s?.found ? [s.claim] : [])];
  },
};

const only = process.argv[2] ? Object.keys(VARIANTS).filter(k => k.startsWith(process.argv[2])) : Object.keys(VARIANTS);
const results = JSON.parse((() => { try { return readFileSync(DIR + 'results.json', 'utf8'); } catch { return '{}'; } })());
for (let name of only) {
  const fn = VARIANTS[name];
  calls = 0; const t0 = Date.now(); let hit = 0, total = 0, junk = 0, extracted = 0, interesting = 0; const misses = [], perConv = {};
  for (const c of convs) {
    const { sim, cat } = village(c.seed, c.day);
    const A = c.names ? sim.agents.find(a => a.name.startsWith(c.names[0])) : sim.agents[c.a];
    const B = c.names ? sim.agents.find(a => a.name.startsWith(c.names[1])) : sim.agents[c.b];
    const claims = (await fn(sim, cat, A, B, c.dialogue)).map(s => s.trim()).filter(Boolean);
    const kept = claims.filter(s => !notClaim(s.replace(/^(my|our)\s+/i, 'X ')));
    junk += claims.length - kept.length; extracted += claims.length;
    interesting += kept.filter(s => (truth[c.id] || []).some(([spec]) => matches(s, spec))).length;
    for (const [spec, label] of truth[c.id] || []) { total++; if (kept.some(s => matches(s, spec))) hit++; else misses.push(`${c.id}: ${label}`); }
    perConv[c.id] = claims;
  }
  if (process.env.TAG) name += ' ' + process.env.TAG;
  results[name] = { hit, total, junk, extracted, interesting, calls, secs: (Date.now() - t0) / 1000, misses, perConv };
  console.log(`${name.padEnd(30)} caught ${hit}/${total} (${Math.round(hit / total * 100)}%) · ${extracted} claims, ${interesting} on an interesting item, ${junk} not-a-claim · ${calls} calls, ${((Date.now() - t0) / 1000 / convs.length).toFixed(1)} s per conversation`);
  writeFileSync(DIR + 'results.json', JSON.stringify(results, null, 1));
}
