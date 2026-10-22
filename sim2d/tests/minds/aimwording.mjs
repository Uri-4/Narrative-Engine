// threadAim's two wordings on widely held beliefs from real runs (runs/nudge-*, gates-s13): how many give an aim that's kept
// (not vague, grounded in someone, a household, a creature, the topic or the belief itself), and the aims side by side. Needs Ollama.
//   node tests/minds/aimwording.mjs labels.json
import { readFileSync } from 'fs';
const { MIND, threadAim } = await import('../../src/minds.js');
const labels = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const NAMES = ['Aldred', 'Brihtric', 'Wilfrith', 'Wynflaed', 'Hild', 'Beorn', 'Ceolwulf', 'Wulfhere', 'Godwin', 'Hereward', 'Eadburh', 'Oswin', 'Wigmund', 'Dunstan', 'Wulfric', 'Werburh', 'Leofwin', 'Godgifu', 'Edric', 'Wulfstan', 'Aelfwynn', 'Saethryth', 'Osgyth', 'Bebba', 'Frideswide', 'Leofrun', 'Hereswith', 'Tostig'];
const words = t => (t.toLowerCase().match(/[a-z']+/g) || []).map(w => w.replace(/'s$/, '').replace(/s$/, '')).filter(w => w.length > 2);
const STOPW = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'their', 'have', 'been', 'make', 'made', 'get', 'see', 'out', 'who', 'about', 'truth', 'find']);
const grounded = (aim, label) => NAMES.some(n => new RegExp(`\\b${n}\\b`).test(aim)) || /\b(hog|boar|wolf|wolves|fox|household|miller|steward|lord|priest|smith|bandit|trader)/i.test(aim) || words(aim).some(w => !STOPW.has(w) && words(label).includes(w));
const out = {};
for (const w of ['truth-first', 'change']) {
  MIND.aimWording = w; out[w] = [];
  for (const l of labels) { const r = await threadAim(l, { seed: 1, names: NAMES }); out[w].push(r && grounded(r.aim, l) ? r.aim : null); }
}
labels.forEach((l, i) => console.log(`${l.slice(0, 60).padEnd(60)} | ${String(out['truth-first'][i]).padEnd(36)} | ${out.change[i]}`));
for (const w of Object.keys(out)) console.log(`${w}: ${out[w].filter(Boolean).length}/${labels.length} kept`);
