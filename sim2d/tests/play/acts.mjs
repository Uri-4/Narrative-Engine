// The headless player's deeds (Uri, 26 Oct: a player who acts): a blow and moving into an empty house, as in the lab. No model:
// the LLM pointed at a closed port.   node tests/play/acts.mjs
import { mkdirSync, writeFileSync, rmSync } from 'fs';
const R = '../../src/';
const { LLM } = await import(R + 'llm.js'); LLM.url = 'http://127.0.0.1:9/api/chat'; LLM.timeoutS = 1;
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js'); const { Catalogue } = await import(R + 'catalogue.js');
const { MIND } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { FOOD, setupFood } = await import(R + 'food.js'); const { setupProperty, isEmpty } = await import(R + 'property.js'); const { playTurn } = await import(R + 'play.js');
const { CURIOUS } = await import(R + 'curiosity.js');
let fails = 0; const ok = (c, m) => { console.log(`  ${c ? 'ok ' : 'FAIL'}  ${m}`); if (!c) fails++; };
MIND.on = true; WORLD.on = true; FOOD.on = true; CURIOUS.on = false;
const s = new Sim({ seed: 17, scenario: LORE_RICH }); s.cat = new Catalogue(s); s.lens = 'evidence'; s.world = createWorld(s); setupFood(s); setupProperty(s);
while (s.t < 600) s.step();
const dir = 'runs/test-acts'; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
const A = s.agents.find(a => !a.gone && a.role === 'farmer' && !a.inside);
writeFileSync(`${dir}/move-0.json`, JSON.stringify({ to: A.name, strike: true }));
const n0 = (s.ledger || []).length, r = await playTurn(s, s.cat, dir, 0, new Map(), null, 5);
const e = (s.ledger || []).slice(n0).find(x => x.kind === 'attack');
ok(r.did === 'strike' && /hit|missed|killed/.test(r.result), `a blow: ${r.result} (${r.text})`);
ok(!!e && e.by.includes('player') && e.who.includes(A.id) && e.known[A.id], `a deed in the ledger: "${e?.text}", known to ${Object.keys(e?.known || {}).length}`);
ok(!!s.pcGrudge?.[A.id], `${A.name} holds it against you`);
const empty = s.map.buildings.filter(b => b.kind === 'house' && isEmpty(s, b)).length;
writeFileSync(`${dir}/move-1.json`, JSON.stringify({ take: true }));
const r2 = await playTurn(s, s.cat, dir, 1, new Map(), r, 5);
ok(r2.did === 'take house' && (empty ? r2.result === 'yes' && s.playerHome != null : r2.result === 'no'), `${empty} empty house(s): ${r2.result} (${r2.text})`);
rmSync(dir, { recursive: true, force: true });
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
