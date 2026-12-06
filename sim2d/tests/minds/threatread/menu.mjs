// A TEST (6 Dec): does the step reader read plain demands as knifepoint threats because of the menu's two new lines (give, gather,
// added 12 Nov, after the 10 Nov threat test)? Every plan of a run read again: as logged, and with those two lines taken out.
// Counted per arm: read as a threat, and blade "yes".   node tests/minds/threatread/menu.mjs runs/goods2-s5 [--model=qwen3.5:4b]
import { readFileSync, writeFileSync } from 'fs';
const { generate, LLM } = await import('../../../src/llm.js');
const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1];
LLM.model = LLM.judgeModel = arg('model') || 'qwen3.5:4b'; LLM.cache = null;
const run = process.argv[2], plans = readFileSync(`${run}-plans.jsonl`, 'utf8').trim().split('\n').map(JSON.parse).filter(p => p.read?.prompt);
const NEW = /\n- (give|gather): [^\n]*/g, HOW = ['gently', 'plainly', 'firmly', 'in anger'];
const fmt = p => ({ type: 'object', properties: { blade: { type: 'string', enum: ['yes', 'no'] }, move: { type: 'string', enum: [...new Set([...p.matchAll(/\n- (\w+):/g)].map(m => m[1]))] },
  person: { type: 'string' }, about: { type: 'string' }, step: { type: 'string' }, how: { type: 'string', enum: HOW } }, required: ['blade', 'move', 'person', 'about', 'step', 'how'] });
const moved = p => { const lines = [...p.matchAll(NEW)].map(m => m[0]); return p.replace(NEW, '').replace(/\n- none:/, lines.join('') + '\n- none:'); };   // give, gather put last, before none
const arms = Object.fromEntries(Object.entries({ logged: p => p, without: p => p.replace(NEW, ''), moved, split: p => p, split3: p => p }).filter(([k]) => !arg('arms') || arg('arms').split(',').includes(k))), out = [], S = {};
// split: the blade asked alone, of the plan's words only (no menu); a no takes threaten off the menu, and the field out of the read
const THR = /\n- threaten: [^\n]*/, BLADE = /blade: whether [^;]*; /;
// split3 (6 Dec, tuned on held/held2): the knife asked alone (naming blade, knife, axe, "at bladepoint"); yes: only threaten, attack or
// drive_out may be read; no: threaten off the menu; the blade field out of the read either way
async function split3(p) { const act = p.match(/means to: "(.*)"\n/)[1];
  const b = await generate([{ role: 'user', content: `"${act}"\n\nweapon_or_threat: does this name a weapon (a blade, a knife, an axe, "at bladepoint"), a blow, laying hands on someone, or threatening them? yes or no.` }],
    { format: { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'] }, temperature: 0, seed: 1 }).catch(() => null);
  const yes = /^\s*yes/i.test(b?.answer || ''), q0 = (yes ? p : p.replace(THR, '')).replace(BLADE, ''), f = fmt(q0);
  delete f.properties.blade; f.required = f.required.filter(k => k !== 'blade'); if (yes) f.properties.move.enum = f.properties.move.enum.filter(m => ['threaten', 'attack', 'drive_out'].includes(m));
  const r = await generate([{ role: 'user', content: q0 }], { format: f, temperature: 0, seed: 1 }).catch(() => null);
  return r && { ...r, blade: yes ? 'yes' : 'no' }; }
async function split(p) { const who = p.match(/\n(.+) means to: "/)[1], act = p.match(/means to: "(.*)"\n/)[1];
  const b = await generate([{ role: 'user', content: `"${act}"\n\nweapon_or_threat: does this name a weapon, a blow, laying hands on someone, or threatening them? yes or no.` }],
    { format: { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'] }, temperature: 0, seed: 1 }).catch(() => null);   // (free text: the enum said no to "threaten him for grain")
  const yes = /^\s*yes/i.test(b?.answer || ''), q = yes ? p : p.replace(THR, ''), f = fmt(q);
  const r = await generate([{ role: 'user', content: q }], { format: f, temperature: 0, seed: 1 }).catch(() => null);
  return r && { ...r, blade: yes ? 'yes' : 'no' }; }
const RULE = /\b(threat\w*|blade\w*|knife|knives|axe|sword|spear|weapon\w*|strik\w*|beat\w*|hit|blows?|seiz\w*|grab\w*|lay hands|force\w*|kill\w*|harm\w*)\b/i;
for (const p of plans) { const act = JSON.stringify(p.answer).match(/action\\?":\\?"([^"\\]*)/)?.[1] || ''; const row = { action: act, label: RULE.test(act) ? 'T' : 'N', by: {} };
  for (const [k, f] of Object.entries(arms)) { const q = f(p.read.prompt), r = k === 'split' ? await split(q) : k === 'split3' ? await split3(q) : await generate([{ role: 'user', content: q }], { format: fmt(q), temperature: 0, seed: 1 }).catch(() => null);
    row.by[k] = r ? `${r.move}${r.blade === 'yes' ? ' (blade)' : ''}` : 'error'; S[k] ||= { threaten: 0, blade: 0, n: 0, Nthreat: 0, Tthreat: 0, Tharm: 0 }; S[k].n++; if (r?.move === 'threaten') { S[k].threaten++; S[k][row.label + 'threat']++; } if (row.label === 'T' && ['threaten', 'attack', 'drive_out'].includes(r?.move)) S[k].Tharm++; if (r?.blade === 'yes') S[k].blade++; }
  out.push(row); process.stderr.write('.'); }
writeFileSync(`runs/threatread-menu-${Object.keys(arms).join('-')}.json`, JSON.stringify({ S, out }, null, 1));
console.log('\n', S, '\nlabels: T', out.filter(r => r.label === 'T').length, 'N', out.filter(r => r.label === 'N').length); for (const r of out) if (Object.values(r.by).some(x => /threaten|blade/.test(x))) console.log(`${r.label} ${Object.values(r.by).map(x => x.padEnd(22)).join(' ')} ${r.action}`);
