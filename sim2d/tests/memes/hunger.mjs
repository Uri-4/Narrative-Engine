// News hunger (Uri, 25 Oct, his own): the fewer memes a villager has heard lately, the more readily memes go through them; quiet makes
// them hungry, a run of news sates them; the gossipy and open run higher than the dour.   node tests/memes/hunger.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MEME, hungerOf, noteHeard } = await import(R + 'memes.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH }), f2 = x => x.toFixed(2);
const [a, b] = s.agents.filter(x => x.role === 'farmer' && !x.gone).map(x => x.id);
s.dispositions[a] = { ...s.dispositions[a], credulity: 0.9, wariness: 0.1, intelligence: 0.8 };   // gossipy, open, quick
s.dispositions[b] = { ...s.dispositions[b], credulity: 0.1, wariness: 0.9, intelligence: 0.3 };   // dour
ok(hungerOf(s, a) > hungerOf(s, b), `quiet, the gossipy hungrier than the dour: ${f2(hungerOf(s, a))} / ${f2(hungerOf(s, b))}`);
const q = hungerOf(s, a); for (let k = 0; k < 12; k++) noteHeard(s, a);
ok(hungerOf(s, a) < q / 2, `a run of news sates them: ${f2(q)} → ${f2(hungerOf(s, a))}`);
const sated = hungerOf(s, a); s.t += 1440;
ok(hungerOf(s, a) > sated, `a quiet day and they're hungry again: ${f2(hungerOf(s, a))}`);
// through uptake: the same telling lands harder on the hungry
const ev = s.models.find(m => m.def.id === 'evidence'), t = { id: 'th', label: '?' }; s.topics.push(t);
const c = s.addClaim({ id: 'hc', topic: 'th', label: 'The mill wheel cracked', value: 1 });
const w = id => ev.inst.view(id, 'th').held.find(h => h.root === 'hc') ? ev.inst.view(id, 'th').conviction : 0;
ev.inst.seed(b, c, 0.5); const S = s.agents.find(x => x.role === 'smith').id; ev.inst.seed(S, c, 5);
const before = ev.inst.view(b, 'th').detail; s.whisper(b, 'hc', 1, 'heard said'); const hungryGain = ev.inst.view(b, 'th').detail;
ok(before !== hungryGain, `heard said, counted and taken up: ${before} → ${hungryGain}`);
MEME.hunger.on = false; ok(hungerOf(s, a) === 0, 'MEME.hunger off: none');
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
