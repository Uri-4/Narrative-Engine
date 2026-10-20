// Dry-run of FARMING.md v1 numbers (no model): stores = acres × yield × (1 − blight); daily eating; the feorm at
// Martinmas by acres; hunger and death. Households from the seed-13 village. All numbers PLACEHOLDER, for Uri to set.
const H = {   // household: [acres, blight, other loss (sold seed grain etc.), mouths: adults, children]
  Cotter: [4, 0.3, 0, 2, 2], Hale: [12, 0.7, 0, 2, 2], Marsh: [15, 0.3, 0.3, 2, 2], Thatch: [14, 0.3, 0, 2, 1],
  Reeve: [20, 0.2, 0, 2, 2], Fenn: [10, 0.5, 0, 2, 1], Brook: [12, 0.3, 0, 2, 2], Ashby: [8, 0.2, 0, 2, 1] };
function run(P, label) {
  const rows = [];
  for (const [f, [ac, bl, loss, ad, ch]] of Object.entries(H)) {
    let store = ac * P.yield * (1 - bl) * (1 - loss) * (1 - (P.other || 0)) - ac * P.seed;   // seed kept back for spring is not eaten
    const start = store, need = ad * P.adult + ch * P.child, people = [...Array(ad).fill(1), ...Array(ch).fill(P.childFrail)];
    const hunger = people.map(() => 0), dead = people.map(() => null); let hungryFrom = null, owed = 0;
    for (let d = 1; d <= P.days; d++) {
      if (d === P.martinmas) { const due = ac * P.feorm, paid = Math.min(due, Math.max(0, store)); store -= paid; owed = due - paid; }
      const alive = people.map((_, i) => dead[i] == null), want = need * alive.filter(Boolean).length / people.length;
      const eat = Math.min(want, Math.max(0, store)); store -= eat; const fed = want ? eat / want : 1;
      if (fed < 1 && hungryFrom == null) hungryFrom = d;
      people.forEach((frail, i) => { if (!alive[i]) return; hunger[i] = Math.max(0, hunger[i] + (fed < 1 ? P.hungerUp * (1 - fed) * frail : -P.hungerDown)); if (hunger[i] >= 1) dead[i] = d; });
    }
    rows.push(`${f.padEnd(7)} ${String(ac).padStart(2)}ac blight ${bl} · starts ${start.toFixed(0).padStart(3)} bu = ${(start / need).toFixed(0).padStart(3)} days · ` +
      `feorm owed after paying ${owed.toFixed(0)} · hungry from ${hungryFrom ?? '-'} · dead: ${dead.filter(x => x != null).map(x => 'day ' + x).join(', ') || 'none'}`);
  }
  console.log(`\n${label}`); for (const r of rows) console.log('  ' + r);
}
const base = { yield: 6, seed: 2, other: 0.35, adult: 0.02, child: 0.012, childFrail: 1.5, feorm: 1.5, martinmas: 14, days: 200, hungerUp: 0.012, hungerDown: 0.02 };
run(base, 'D: yield 6 bu/acre net, a third more to ale, beasts and sales, feorm 1.5 bu/acre, slow hunger (about 85 days unfed kills)');
run({ ...base, yield: 7 }, 'E: as D, yield 7');
run({ ...base, feorm: 1 }, 'F: as D, a kinder lord: feorm 1 bu/acre');
// the middle ground: a compact sweep (households short at Martinmas, dead by day 60 / by spring, of 8 households)
console.log('\nsweep: yield · other uses · feorm → short at Martinmas · houses with a death by day 60 · by day 200');
for (const yieldA of [7, 8, 9]) for (const other of [0.2, 0.3]) for (const feorm of [1, 1.5]) {
  const P = { ...base, yield: yieldA, other, feorm }; let short = 0, d60 = 0, d200 = 0;
  for (const [ac, bl, loss, ad, ch] of Object.values(H)) {
    let store = ac * P.yield * (1 - bl) * (1 - loss) * (1 - P.other) - ac * P.seed; const need = ad * P.adult + ch * P.child;
    let h = 0, first = null;
    for (let d = 1; d <= P.days; d++) { if (d === P.martinmas) { if (store < ac * P.feorm + need * 30) short++; store -= Math.min(ac * P.feorm, Math.max(0, store)); }
      const eat = Math.min(need, Math.max(0, store)); store -= eat; const fed = eat / need; h = Math.max(0, h + (fed < 1 ? P.hungerUp * (1 - fed) * P.childFrail : -P.hungerDown)); if (h >= 1 && first == null) first = d; }
    if (first != null && first <= 60) d60++; if (first != null) d200++;
  }
  console.log(`  ${yieldA} · ${other} · ${feorm} → ${short} · ${d60} · ${d200}`);
}
