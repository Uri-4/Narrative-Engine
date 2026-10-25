// A TEST, not in the sim (Uri, 25 Oct: "I said test"): reading a spoken plan with fixed choices, beside the read the sim uses
// (minds.js readMind: a free quote and aim, then the DECLARE phrase list, clause cutting and the turn-of-speech patterns). Here the
// model picks what kind of thing was said from a list, what they will do from the sim's moves, and whom from the villagers; the
// quote is still checked in code, nothing else. Same hand-labelled talks (plans.json), same scoring as planread.mjs. Needs Ollama.
//   node tests/minds/planread-fixed.mjs [--seeds=2] [--mode=yes|list|confirm]
import { readFileSync } from 'fs';
import { readMind } from '../../src/minds.js';
import { generate } from '../../src/llm.js';
const { cases } = JSON.parse(readFileSync(new URL('./plans.json', import.meta.url)));
// MODE list: the kind of thing said picked from KINDS (first try: 0/28 plans read, the 3B picked "a turn of speech" or "none");
// MODE yes: a yes or no on their own plan, the rest as fixed choices (0/28 too: the 3B said no to "I mean to drive the wild hogs
// out of our fields", the 7B yes). MODE confirm: the sim's read as now, and the yes/no read on the 7B only where it found a plan,
// as the stranger's threats are (chat.js confirmForce)
const MODE = process.argv.find(x => x.startsWith('--mode='))?.split('=')[1] || 'yes';
const seeds = +(process.argv.find(x => x.startsWith('--seeds='))?.split('=')[1] || 2);
const KINDS = ['says what they themself will do or mean to do', 'tells others what to think, do or be careful of', 'a turn of speech ("I\'ll be honest", "I\'ll tell you")', 'asks or presses the one they are talking with', 'none of these'];
const DOING = ['talk someone into joining them', 'ask someone what they know', 'confront someone', 'tell someone in authority', 'question someone hard', 'hunt animals', 'drive someone out of Ashwick', 'attack someone', 'something else'];
async function readFixed(name, lines, names, seed) {
  const first = MODE === 'list' ? { said: { type: 'string', enum: KINDS } } : { own_plan: { type: 'boolean' } };
  const fmt = { type: 'object', properties: { ...first, plan_quote: { type: 'string' }, doing: { type: 'string', enum: DOING },
    about: { type: 'string', enum: [...names, 'the wild hogs', 'no one'] }, needs_others: { type: 'boolean' } }, required: [Object.keys(first)[0], 'plan_quote', 'doing', 'about', 'needs_others'] };
  const r = await generate([{ role: 'user', content: `What ${name}, a villager, said in a conversation:\n${lines.join('\n')}\n\n` +
    (MODE === 'list' ? `said: which is it, most of all?\n` : `own_plan: does ${name} say what they themself will do or mean to do? Telling others what to think or do, a turn of speech ("I'll be honest"), or asking the one they talk with, is no.\n`) +
    `plan_quote: if ${name} says what they themself will do, copy those words; else "".\n` +
    `doing: what ${name} will do. about: who or what it is aimed at.\nneeds_others: does it need several villagers together?` }], { format: fmt, temperature: 0, seed, model: MODE === 'yes' ? undefined : 'qwen2.5:7b' });
  if (!r || (MODE === 'list' ? r.said !== KINDS[0] : !r.own_plan)) return { aim: null, r: { ...r, said: MODE === 'list' ? r?.said : `own ${r?.own_plan}` } };
  const low = lines.join(' ').toLowerCase(), q = (r.plan_quote || '').toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean);
  const quoted = q.length >= 2 && q.filter(w => low.includes(w)).length / q.length >= 0.8;
  return { aim: quoted ? `${r.doing} · ${r.about}` : null, r };
}
const score = () => ({ hit: 0, falseAim: 0, right: 0, n: 0, ms: 0 }), S = { now: score(), fixed: score() };
for (const [i, c] of cases.entries()) for (let s = 0; s < seeds; s++) {
  const t0 = Date.now(), a = (await readMind(c.who, c.lines, { names: c.names, seed: s }))?.aim || null, t1 = Date.now();
  const f = MODE === 'confirm' && !a ? { aim: null, r: { said: 'not asked' } } : await readFixed(c.who, c.lines, c.names || [], s), t2 = Date.now(); S.now.ms += t1 - t0; S.fixed.ms += t2 - t1;
  for (const [k, aim] of [['now', a], ['fixed', f.aim]]) { const x = S[k];
    if (c.plan === true) { x.n++; if (aim) { x.hit++; x.right++; } } else if (c.plan === false) { x.n++; if (aim) x.falseAim++; else x.right++; } }
  if (c.plan !== null && (!!a !== c.plan || !!f.aim !== c.plan) || c.plan) console.log(`${c.plan === null ? '·' : c.plan ? 'PLAN' : 'none'} ${i} ${c.who}  now ${!!a === c.plan ? 'ok' : '✗'} ${JSON.stringify(a)}  fixed ${!!f.aim === c.plan ? 'ok' : '✗'} ${JSON.stringify(f.aim)} [${f.r?.said?.slice(0, 20)}]`);
}
const plans = cases.filter(c => c.plan === true).length * seeds, non = cases.filter(c => c.plan === false).length * seeds, calls = cases.length * seeds;
for (const [k, x] of Object.entries(S)) console.log(`${k.padEnd(5)} ${x.right}/${x.n} right: plans read ${x.hit}/${plans}, aims where there's no plan ${x.falseAim}/${non} · ${(x.ms / calls / 1000).toFixed(1)} s a read`);
