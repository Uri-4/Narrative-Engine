// threadAim with the entities named in code (MIND.aimWording 'entities': no examples, who chosen from the list) against the
// current wording, on widely held beliefs from real runs, each with its own run's entities. Needs Ollama.
//   node tests/minds/aimentities.mjs items.json      (items: [{label, entities, names}])
import { readFileSync } from 'fs';
const { MIND, threadAim } = await import('../../src/minds.js');
const items = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const words = t => (t.toLowerCase().match(/[a-z']+/g) || []).map(w => w.replace(/'s$/, '').replace(/s$/, '')).filter(w => w.length > 2);
const STOPW = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'their', 'have', 'been', 'make', 'made', 'get', 'see', 'out', 'who', 'about', 'truth', 'find']);
// (the current check, roughly: names a villager or household, an office or creature, or shares a word with the belief)
const groundedOld = (aim, it) => it.names.some(n => new RegExp(`\\b${n}\\b`).test(aim)) || /\b(hog|household|steward|lord|priest|smith)/i.test(aim) || words(aim).some(w => !STOPW.has(w) && words(it.label).includes(w));
const res = { 'truth-first': [], entities: [] };
for (const w of Object.keys(res)) {
  MIND.aimWording = w;
  for (const it of items) {
    const r = await threadAim(it.label, { seed: 1, names: it.names, entities: it.entities });
    const ok = r && (w === 'entities' ? (r.target && r.target !== 'none') || groundedOld(r.aim, it) : groundedOld(r.aim, it));
    res[w].push(ok ? `${r.aim}${w === 'entities' ? `  [${r.target ?? 'none'}]` : ''}` : null);
  }
}
items.forEach((it, i) => console.log(`${it.label.slice(0, 58).padEnd(58)} | ${String(res['truth-first'][i]).padEnd(34)} | ${res.entities[i]}`));
for (const [w, xs] of Object.entries(res)) {
  const kept = xs.filter(Boolean), top = Object.entries(kept.reduce((m, a) => { const k = a.replace(/\s+\[.*$/, '').split(' ').slice(0, 2).join(' ').toLowerCase(); m[k] = (m[k] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 4);
  console.log(`${w}: ${kept.length}/${items.length} kept · commonest openings: ${top.map(([k, n]) => `"${k}" ${n}`).join(', ')}`);
}
