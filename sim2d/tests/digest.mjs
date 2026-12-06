// What a run did, in a screenful, from its own records (no model). The log is the thing to read; this is where to start in it.
//   node tests/digest.mjs runs/demo/s5        (reads s5.log and s5-plans.jsonl)
import { readFileSync, existsSync } from 'fs';
const base = process.argv[2]; if (!base || !existsSync(base + '.log')) { console.error('usage: node tests/digest.mjs runs/<dir>/<name>   (no .log there)'); process.exit(2); }
const log = readFileSync(base + '.log', 'utf8').split('\n'), n = re => log.filter(l => re.test(l)).length;
const J = s => { if (typeof s !== 'string') return s; try { return JSON.parse(s); } catch { return null; } };
const talks = log.filter(l => /^── day \d+ \d\d:\d\d/.test(l)), last = talks.at(-1)?.match(/^── (day \d+ \d\d:\d\d)/)?.[1];
const failedTalks = talks.filter(l => /FAILED$/.test(l)).length, bad = log.filter(l => /^model calls that failed|^✗ stopped/.test(l));
console.log(`\n${base}.log: ${talks.length} voiced talks${failedTalks ? ` (${failedTalks} FAILED: no answer from the model)` : ''}, to ${last || 'no talk'}`);
for (const l of bad) console.log('  ' + l);
console.log(`  the chain, counted: ${n(/⇒ born/)} claims born of talk · ${n(/⇒ (duplicate|restated)/)} said again · ${n(/⇒ (vague|unsaid)/)} turned away · ${n(/✶ news:/)} deeds that became news`);
if (existsSync(base + '-plans.jsonl')) {
  const plans = readFileSync(base + '-plans.jsonl', 'utf8').trim().split('\n').map(J).filter(Boolean), by = {};
  for (const p of plans) { const m = (J(p.read?.answer) || p.read?.answer)?.move; if (m) by[m] = (by[m] || 0) + 1; }
  console.log(`  ${plans.length} plans made by ${new Set(plans.map(p => p.who)).size} villagers; read as steps: ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`);
}
const news = log.filter(l => /✶ news:/.test(l)).map(l => l.trim().replace(/^✶ news: /, '').replace(/ \((seen|unseen).*$/, ''));
if (news.length) console.log(`  the first news:\n${news.slice(0, 6).map(x => '    ' + x).join('\n')}`);
console.log(`\nTo follow one thread: pick a name from the news and search the log for it (grep -n "Edric" ${base}.log | less).`);
