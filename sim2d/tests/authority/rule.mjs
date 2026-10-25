// Becoming lord (authority.js; Uri, 24 Oct: "become lord of Ashwick"): the stranger orders each gatekeeper (steward, priest, reeve)
// to take his word on the lord's powers; each chooses in character (a stand-in here); holding them all is news to all Ashwick, on
// "Who is lord of Ashwick now?" (ruler(), PLACEHOLDER measure). No LLM.  node tests/authority/rule.mjs
const R = '../../src/';
const { Sim } = await import(R + 'sim.js'); const { LORE_RICH } = await import(R + 'scenario.js');
const { MIND } = await import(R + 'minds.js'); const { WORLD, createWorld } = await import(R + 'world/world.js');
const { AUTH, registerAuthority, playerForce, ruler, holderOf } = await import(R + 'authority.js'); const { Catalogue } = await import(R + 'catalogue.js');
MIND.on = true; WORLD.on = true;
let bad = 0; const check = (ok, what) => { console.log(ok ? '  ok ' : '  ✗  ', what); if (!ok) bad++; };
const s = new Sim({ seed: 5, scenario: LORE_RICH, pop: { adults: 3 } }); s.world = createWorld(s); registerAuthority(s); s.cat = new Catalogue(s); while (s.t < 600) s.step();
const lord = s.agents.find(a => a.role === 'lord');
check(ruler(s) === lord?.id, `the lord holds all at the start: ${lord?.name}`);
MIND.decider = () => ({ yes: true });
const said = { prices: 'set the grain price at my word', rent: 'collect the food-rent at my word', judge: 'judge disputes at my word', tally: 'keep the tally at my word' };
for (const [p, words] of Object.entries(said)) {
  const gk = s.agents.find(a => !a.gone && a.role === AUTH.powers[p].gate);
  if (!gk) { check(false, `a ${AUTH.powers[p].gate} to carry ${p}`); continue; }
  const r = await playerForce(s, gk.id, 'command', words);
  check(holderOf(s, p) === 'player', `${gk.name}: ${r.text}`);
}
check(ruler(s) === 'player', 'the stranger holds all the lord held');
check(s.ledger.some(e => e.kind === 'rule' && /stranger in the blue cloak now holds all/.test(e.text)), 'news to all Ashwick: ' + (s.ledger.find(e => e.kind === 'rule')?.text || 'none'));
check(s.topics.some(t => /lord of Ashwick now/.test(t.label || t.question || '')), 'on the question "Who is lord of Ashwick now?"');
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
