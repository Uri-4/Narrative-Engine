// How storylines fare over a long run, from a headless run's text (node tests/storylines.mjs runs/long-a.txt):
// for each plotline, the days it was alive, its size over time, whether it split, and new ones per day.
import fs from 'fs';
const text = fs.readFileSync(process.argv[2], 'utf8').split('\n');
const days = [];   // [{ day, lines: { aim: { n, tag } } }]
for (const l of text) {
  const m = l.match(/^═ day (\d+) · \d+ plotlines: (.*)$/);
  if (!m) continue;
  const lines = {};
  if (m[2] !== 'none') for (const part of m[2].split(/; (?=[^;]*\(\d+)/)) {
    const p = part.match(/^(.*) \((\d+)(?:, ([^)]*))?\)$/);
    if (p) lines[p[1]] = { n: +p[2], tag: p[3] || '' };
  }
  days.push({ day: +m[1], lines });
}
const life = {};
for (const { day, lines } of days) for (const [aim, { n, tag }] of Object.entries(lines)) {
  const L = life[aim] ||= { first: day, last: day, sizes: [], tag };
  L.last = day; L.sizes.push(n);
}
console.log(`${days.length} days, ${Object.keys(life).length} plotlines seen\n`);
console.log('per day: alive / new');
console.log(days.map(d => `d${d.day}:${Object.keys(d.lines).length}/${Object.keys(d.lines).filter(a => life[a].first === d.day).length}`).join(' '));
console.log('\nplotlines (first–last day, size over time):');
for (const [aim, L] of Object.entries(life).sort((a, b) => a[1].first - b[1].first))
  console.log(`  d${L.first}–d${L.last} (${L.last - L.first + 1}d) ${L.tag ? `[${L.tag}] ` : ''}${aim}: ${L.sizes.join(' ')}`);
const spans = Object.values(life).map(L => L.last - L.first + 1), lastDay = days.at(-1)?.day;
console.log(`\nmedian life ${spans.sort((a, b) => a - b)[spans.length >> 1] || 0} days; still alive at the end: ${Object.values(life).filter(L => L.last === lastDay).length}; ` +
  `begun in the last third: ${Object.values(life).filter(L => L.first > lastDay * 2 / 3).length}`);
