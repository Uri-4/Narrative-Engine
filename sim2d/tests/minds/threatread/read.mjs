// A TEST of the step reader's threat reading (10 Nov). In the l10 runs (6 Nov) the reader made a knifepoint threat of 359 plans, and
// in most the villager's own words only demanded, confronted or told (Uri: "threats should be possible but not common unless things
// get heated first"). Each case is a plan the 4B wrote and the reader's prompt as logged (harvest.mjs); labels.json says by the
// plan's words whether a threat is meant (T), not meant (N) or either (E, not scored), set before any wording here was run. A
// wording is the logged prompt with lines replaced. Scored: of the N, how many are still read as a threat; of the T, how many still
// are; of the plans read otherwise before, how many keep their move.
//   node tests/minds/threatread/read.mjs [--set=tune] [--only=base,deed] [--model=qwen3.5:4b]   → runs/threatread-<set>.json
import { readFileSync, writeFileSync } from 'fs';
const { generate, LLM } = await import('../../../src/llm.js');
const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1];
LLM.model = LLM.judgeModel = arg('model') || 'qwen3.5:4b'; LLM.cache = null;
const set = arg('set') || 'tune', here = new URL('.', import.meta.url).pathname;
const cases = JSON.parse(readFileSync(here + 'cases.json', 'utf8'))[set], L = JSON.parse(readFileSync(here + 'labels.json', 'utf8'))[set] || { T: [], E: [] };
const lab = x => L.T.includes(x.id) ? 'T' : L.E.includes(x.id) ? 'E' : 'N';
const sub = (p, a, b) => { if (!p.includes(a)) throw new Error('line not in the logged prompt: ' + a); return p.replace(a, b); };
const THREAT = '- threaten: force {person} at knifepoint to {about} (hand over grain, keep quiet, or obey you): they may give way or stand firm';
const CONFRONT = '- confront: confront {person} about {about}', MEANT = '(talking with someone to help them is not confronting them)';
const deed = p => sub(sub(p, THREAT, '- threaten: hold a blade to {person}, or lay hands on them, to make them {about} (hand over grain, keep quiet, or obey you): they may give way or stand firm'),
  CONFRONT, '- confront: confront {person} about {about}, or demand it of them, in words');
const meant = p => sub(p, MEANT, '(talking with someone to help them is not confronting them; a demand made in words is confronting, and it is threatening only where a blade, a blow or a threat is named)');
// bare: the threat's line without its purposes (grain, quiet, obeying), which drew in every plan about grain or silence
const bare = p => meant(sub(sub(p, THREAT, '- threaten: hold a blade to {person}, or lay hands on them, to make them do as you say: they may give way or stand firm'),
  CONFRONT, '- confront: confront {person} about {about}, or demand it of them, in words'));
// blade: asked first, before the move, whether the plan's own words name a weapon or force (the answer is the first field)
const MOVE = 'move: which kind of step it is';
const blade = p => { const who = p.match(/\n(.+) means to: "/)[1]; return sub(bare(p), MOVE, `blade: whether the words of what ${who} means to do name a blade, a knife, a blow, laying hands on someone or threatening them: yes or no; ` + MOVE); };
// the aim: with "X wants: threaten Y" above the plan, the reader played the aim and not the plan (a visit to Z read as a threat to Y)
const WANTS = /\n\n(.+) wants: (.+)\.\n(.+ means to: ".*")\n/s;
const noaim = p => { if (!WANTS.test(p)) throw new Error('no aim line'); return blade(p).replace(WANTS, '\n\n$3\n'); };
const aimafter = p => { if (!WANTS.test(p)) throw new Error('no aim line'); return blade(p).replace(WANTS, '\n\n$3\n(In the end $1 wants: $2. The step is what they mean to do now.)\n'); };
const alone = p => sub(noaim(p), 'or demand it of them, in words', 'or demand it of them, in words alone, no weapon drawn');
const after = p => sub(aimafter(p), 'or demand it of them, in words', 'or demand it of them, in words alone, no weapon drawn');
// plain: after, with the confront line left as it was (does a demand need naming there once the blade is asked about?)
const plain = p => sub(after(p), '- confront: confront {person} about {about}, or demand it of them, in words alone, no weapon drawn', CONFRONT);
// words: alone (no aim line), and the blade question names "at bladepoint" (held: 4 of 15 threats said so were answered no)
const words = p => sub(alone(p), 'name a blade, a knife, a blow, laying hands on someone or threatening them', 'name a blade or a knife (drawn, or "at bladepoint", "at knifepoint"), a blow, laying hands on someone, or threatening them');
// words2: "confronts X at bladepoint" was still read as a confronting (tune 2, wide 3): said in the line on what is meant
const words2 = p => sub(words(p), 'a demand made in words is confronting, and it is threatening only where a blade, a blow or a threat is named', 'demanding or confronting in words is confronting; the same at bladepoint or with a blade drawn is threatening');
// (6 Dec) live: noaim with the menu's two lines added 12 Nov (give, gather), placed as the sim places them; split: live, with the blade
// asked alone first, of the plan's words only, and threaten taken off the menu where the answer is no (tests/minds/threatread/menu.mjs)
const GIVE = '\n- give: give {person} something of yours, freely: coin, grain or meat ({about}: what, and how much)\n- gather: call a gathering of all who will come, naming a place in the village and an hour for it, about {about}';
const live = p => { const q = noaim(p); return q.replace(/(\n- (?:take_house|steal_grain): [^\n]*)(?![\s\S]*\n- (?:take_house|steal_grain): )/, '$1' + GIVE); };
const split = live;
const WORDINGS = { base: p => p, deed, meant, both: p => meant(deed(p)), bare, blade, noaim, aimafter, alone, after, plain, words, words2, live, split, split2: live, split3: live };
const only = (arg('only') || Object.keys(WORDINGS).join(',')).split(',');
const fmt = { type: 'object', properties: { blade: { type: 'string', enum: ['yes', 'no'] }, move: { type: 'string' }, person: { type: 'string' }, about: { type: 'string' }, step: { type: 'string' },
  how: { type: 'string', enum: ['gently', 'plainly', 'firmly', 'in anger'] } }, required: ['move', 'person', 'about', 'step', 'how'] };
const out = {}, HAS = w => ['live', 'split', 'split2', 'split3', 'blade', 'noaim', 'aimafter', 'alone', 'after', 'plain', 'words', 'words2'].includes(w);
for (const w of only) {
  const rows = [];
  for (const c of cases) {
    let p = WORDINGS[w](c.prompt), knife = null;
    if (w === 'split' || w === 'split2' || w === 'split3') { const b = await generate([{ role: 'user', content: `"${c.action}"\n\nweapon_or_threat: does this name a weapon${w === 'split3' ? ' (a blade, a knife, an axe, "at bladepoint")' : ''}, a blow, laying hands on someone, or threatening them? yes or no.` }],
        { format: { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'] }, temperature: 0, seed: 1 }).catch(() => null);
      knife = /^\s*yes/i.test(b?.answer || ''); if (!knife) p = p.replace(/\n- threaten: [^\n]*/, ''); if (w !== 'split2' || !knife) p = p.replace(/blade: whether [^;]*; /, ''); }
    const moves = [...p.matchAll(/^- (\w+):/gm)].map(m => m[1]);
    const { blade: B, ...props } = fmt.properties, f = { type: 'object', properties: { ...(HAS(w) ? { blade: B } : {}), ...props, move: { type: 'string', enum: moves } }, required: [...(HAS(w) ? ['blade'] : []), ...fmt.required] };
    let x = await generate([{ role: 'user', content: p }], { format: w === 'split' || ((w === 'split2' || w === 'split3') && !knife) ? { ...f, properties: (({ blade, ...q }) => q)(f.properties), required: f.required.filter(k => k !== 'blade') }
      : w === 'split2' ? { ...f, properties: { ...f.properties, blade: { type: 'string', enum: ['yes'] } } }
      : w === 'split3' ? { ...f, properties: (({ blade, ...q }) => ({ ...q, move: { type: 'string', enum: knife ? moves.filter(m => ['threaten', 'attack', 'drive_out'].includes(m)) : moves } }))(f.properties), required: f.required.filter(k => k !== 'blade') } : f, temperature: 0, seed: 1 }).catch(() => null);
    if (['split', 'split2', 'split3'].includes(w) && x) x = { ...x, blade: knife ? 'yes' : 'no' };
    rows.push({ id: c.id, label: lab(c), action: c.action, was: c.was, move: x?.move || null, blade: x?.blade, how: x?.how, step: x?.step, person: x?.person });
    process.stderr.write('.');
  }
  out[w] = rows;
  const of = (k, f) => { const xs = rows.filter(r => r.label === k); return `${xs.filter(f).length}/${xs.length}`; };
  const other = rows.filter(r => r.was !== 'threaten' && r.label !== 'E');
  const tally = {}; for (const r of rows) tally[r.move] = (tally[r.move] || 0) + 1;
  console.log(`\n${w}: N read as a threat ${of('N', r => r.move === 'threaten')}, T read as a threat ${of('T', r => r.move === 'threaten')} (or an attack ${of('T', r => r.move === 'attack')}), ` +
    `others keeping their move ${other.filter(r => r.move === r.was).length}/${other.length}, no answer ${rows.filter(r => !r.move).length}\n  ${JSON.stringify(tally)}`);
  if (HAS(w)) console.log(`  blade said yes: N ${of('N', r => r.blade === 'yes')}, T ${of('T', r => r.blade === 'yes')}; a threat only where blade is yes: N ${of('N', r => r.move === 'threaten' && r.blade === 'yes')}, T ${of('T', r => r.move === 'threaten' && r.blade === 'yes')}`);
}
const file = here + `../../../runs/threatread-${set}.json`; let old = {}; try { old = JSON.parse(readFileSync(file, 'utf8')); } catch {}
writeFileSync(file, JSON.stringify({ ...old, ...out }, null, 1));
