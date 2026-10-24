// threadAim's aims as the planner reads them (minds.js aimWords), on the bracketed aims of recorded runs: before → after. No model.
// node tests/minds/aimwords.mjs [run ...]      (a few fixed cases are checked; the runs' aims are shown)
import { readFileSync } from 'fs';
const { aimWords, MIND } = await import('../../src/minds.js');
let bad = 0; const check = (got, want) => { const ok = got === want; if (!ok) bad++; console.log(ok ? '  ok ' : '  ✗  ', got, ok ? '' : `(want: ${want})`); };
const P = n => ({ name: n, also: [n.split(' ')[0]] }), H = { name: 'the wild hogs', also: ['wild hogs', 'hogs'] };
const ents = ['Aldred the smith', 'Ceolwulf the steward', 'Godwin the priest', 'Wilfrith Wanderer', 'Edric of the cottages', 'Hild the alewife'].map(P).concat([H]);
const E = n => ents.find(e => e.name === n);
check(aimWords('punish the wild hogs', E('Aldred the smith'), ents).aim, 'punish the wild hogs');
check(aimWords('should be dismissed', E('Ceolwulf the steward'), ents).aim, 'see Ceolwulf the steward dismissed');
check(aimWords('should regulate salt', E('Godwin the priest'), ents).aim, 'get Godwin the priest to regulate salt');
check(aimWords('should not rule', E('Godwin the priest'), ents).aim, 'get Godwin the priest not to rule');
check(aimWords('wilfrith should be punished', E('Wilfrith Wanderer'), ents).aim, 'see Wilfrith punished');
check(aimWords('edric should confess', E('Edric of the cottages'), ents).aim, 'get Edric to confess');
check(aimWords('edric faces consequences', E('Edric of the cottages'), ents).aim, 'see Edric face consequences');
check(aimWords('aldred raises prices', E('Aldred the smith'), ents).aim, 'see Aldred raise prices');
check(aimWords('hild be punished', E('Hild the alewife'), ents).aim, 'see Hild punished');
check(aimWords('Aldred is a thief', E('Aldred the smith'), ents).aim, 'Aldred is a thief');
check(aimWords('increase support for Aldred', E('Hild the alewife'), ents).aim, 'increase support for Aldred (Hild the alewife)');
check(aimWords('lower his prices', E('Aldred the smith'), ents).aim, 'lower his prices (Aldred the smith)');
check(aimWords('make Aldred answer for it', E('Aldred the smith'), ents).aim, 'make Aldred answer for it');
check(aimWords('suffers less', E('Hild the alewife'), ents).aim, 'see Hild the alewife suffer less');
check(aimWords('closes the alehouse', E('Edric of the cottages'), ents).aim, 'see Edric of the cottages close the alehouse');
check(aimWords('seeks grain', E('Godwin the priest'), ents).aim, 'see Godwin the priest seek grain');
check(aimWords('helps more families', E('Aldred the smith'), ents).aim, 'see Aldred the smith help more families');
check(aimWords("address the villagers' hunger", E('Aldred the smith'), ents).aim, "address the villagers' hunger (Aldred the smith)");
check(aimWords('discuss grain supplies', E('Aldred the smith'), ents).aim, 'discuss grain supplies (Aldred the smith)');
check(aimWords('accusations clarified', E('Wilfrith Wanderer'), ents).aim, 'accusations clarified (Wilfrith Wanderer)');
check(aimWords('fields need protection', E('Hild the alewife'), ents).aim, 'fields need protection (Hild the alewife)');
check(aimWords('punishes the wild hogs', E('Aldred the smith'), ents).aim, 'punishes the wild hogs');
for (const f of process.argv.slice(2)) {
  const d = JSON.parse(readFileSync(f.endsWith('.json') ? f : `runs/${f}.json`, 'utf8'));
  const objs = [...d.agents.filter(a => !a.gone).map(a => P(a.name)), H];
  for (const g of Object.values(d.threadGoals || {})) { const m = g?.aim?.match(/^(.*) \(([^)]*)\)$/); if (!m) continue;
    const r = aimWords(m[1], objs.find(o => o.name === m[2]) || { name: m[2], also: [] }, objs).aim; if (r !== g.aim) console.log(`   ${g.aim}  →  ${r}`); }
}
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
