// Minds bench: the mood / goal model in isolation, no sim. Same idea as tests/extractor.
//   node tests/minds/bench.mjs [reads|threads|drive|plan|joins|act]   (Ollama; LSEED=n for another seed)
// reads:   each case's lines through readMind (one call per speaker): feeling, means to act, aim, needs others; scored
//          against the marks in cases.json (placeholders, the user's to correct)
// threads: the aim a strong thread grants its believers (threadAim), for reading
// plan:    the next step a goal-holder picks (planStep), with the small model and with MIND.planModel, side by side
// joins:   after a recruiting talk, did the one asked say yes (joinVerdict); scored against cases.json
// act:     can each aim be pursued with talk moves (actionable, the planner model)
// drive:   who takes up a thread's goal, by conviction and temperament (driveOf, no LLM); 0.45 is the bar
import { NAMES } from '../../src/village.js'; NAMES.style = 'old';   // recorded conversations use the old names
import { readFileSync } from 'fs';
import { readMind, threadAim, driveOf, planStep, planObjective, mindOf, MIND, joinVerdict, actionable } from '../../src/minds.js';
import { Sim } from '../../src/sim.js';
import { LORE_RICH } from '../../src/scenario.js';
const C = JSON.parse(readFileSync(new URL('./cases.json', import.meta.url)));
const only = process.argv[2], seed = Number(process.env.LSEED || 1);

if (!only || only === 'reads') {
  let feel = 0, act = 0, grp = 0, grpN = 0; const t0 = Date.now();
  for (const c of C.reads) {
    const r = await readMind(c.name, c.lines, { seed });
    const f = (r?.feeling || 'none') === c.feeling, a = !!r?.aim === c.act, g = c.group == null || !r?.aim || r.group === c.group;
    feel += f; act += a; if (c.group != null && c.act) { grpN++; grp += g; }
    console.log(`${f && a && g ? '  ' : '✗ '}${c.lines.join(' / ').slice(0, 110)}${c.made_up ? ' (made up)' : ''}\n    feeling ${r?.feeling || 'none'}${f ? '' : ` (marked ${c.feeling})`} · ` +
      `${r?.aim ? `aim: ${r.aim}${r.group ? ' [with others]' : ''}` : 'no aim'}${a ? '' : ` (marked ${c.act ? 'acts' : 'no aim'})`}${g ? '' : ' (group wrong)'}`);
  }
  const n = C.reads.length;
  console.log(`\nreads: feeling ${feel}/${n}, act ${act}/${n}, group ${grp}/${grpN} · ${((Date.now() - t0) / n / 1000).toFixed(2)} s a call`);
}
if (!only || only === 'threads') {
  console.log('\nthreads:');
  for (const l of C.threads) { const g = await threadAim(l, { seed, names: ['Aldous', 'Giles', 'Piers', 'Tom', 'Lettice', 'Wat', 'Fenn'] }); console.log(`  “${l}”\n     → ${g ? g.aim + (g.group ? ' [with others]' : ' [alone]') : '(none)'}`); }
}
if (!only || only === 'drive') {
  console.log('\ndrive (conviction × temperament; takes the goal at 0.45+):');
  const people = { 'wronged, resents those above': { grievance: 0.9, loyalty: 0.2 }, middling: { grievance: 0.5, loyalty: 0.5 }, 'content, loyal': { grievance: 0.2, loyalty: 0.85 } };
  console.log('  conviction        ' + [0.5, 0.7, 0.9].map(x => String(x).padStart(8)).join('') + '   (angry, at 0.9)');
  for (const [k, d] of Object.entries(people))
    console.log(`  ${k.padEnd(28)}${[0.5, 0.7, 0.9].map(x => driveOf(x, d, null).toFixed(2).padStart(8)).join('')}${driveOf(0.9, d, { kind: 'angry', strength: 1 }).toFixed(2).padStart(10)}`);
}

if (!only || only === 'plan') {
  // goal states (PLACEHOLDER, made up from run v19-minds-b): who holds what, who's with them, what has happened
  const sim = new Sim({ seed: 5, scenario: LORE_RICH }); while (sim.t < 1440 + 600) sim.step();
  const by = n => sim.agents.find(a => a.name.startsWith(n)).id;
  sim.plots = [];
  const cases = [
    { who: 'Osric', aim: 'see Wat Hale punished for taking oats', why: 'Wat Hale takes oats from his fields', with: [], memory: [] },
    { who: 'Osric', aim: 'see Wat Hale punished for taking oats', why: 'Wat Hale takes oats from his fields', with: ['Simon'], memory: ['On day 2 you asked Simon Fenn about the oats, and he joined you.'] },
    { who: 'Piers', aim: 'make Lettice Ashby answer for the missing grain', why: 'Lettice Ashby moves grain to the manor at night', with: ['Isolde', 'Tom'], memory: ['On day 2 Giles Ashby refused to join you.'], refused: ['Giles'] },
    { who: 'Beatrix', aim: 'find out who took the salt cart', objective: 'know who was on the eastern road that day', memory: ['On day 2 Alice Marsh told you she saw Tom Brook on the eastern road with a cart that night.'], why: 'The salt cart was taken on the eastern road', with: [], solo: true },
  ];
  MIND.planSmall = false;   // (21 Oct: the cases aren't leaders, so with planSmall they all planned with the 3B, whatever PLANNER)
  for (const [mname, model] of [['plan', MIND.planModel]]) {
    console.log(`\nplan with ${model || 'the default model'}:`);
    for (const c of cases) {
      sim.mind = {}; sim.plots = [];
      const id = by(c.who), m = mindOf(sim, id);
      const plot = c.solo ? null : { id: 'p1', aim: c.aim, members: { [id]: { part: 'started it' }, ...Object.fromEntries(c.with.map(n => [by(n), { part: 'joined' }])) }, refused: Object.fromEntries((c.refused || []).map(n => [by(n), 0])), status: 'gathering' };
      if (plot) sim.plots.push(plot);
      m.goal = { aim: c.aim, why: c.why, group: !c.solo, topic: null, strength: 0.8, plot: plot?.id || null, objective: c.objective }; m.memory = c.memory.map(text => ({ t: 0, text }));
      const keep = MIND.planModel; MIND.planModel = model; const t0 = Date.now();
      const o = await planObjective(sim, id, { seed }); if (o?.next && o.status !== 'open') m.goal.objective = o.next;
      const st = await planStep(sim, id, { seed }); MIND.planModel = keep;
      console.log(`  ${c.who}: ${c.aim}${c.with.length ? ` (with ${c.with.join(', ')})` : ''}\n     objective: ${o ? `[${o.status}${o.met ? ', outcome met' : ''}] ${m.goal.objective}` : '(failed)'}${o?.news ? `\n     ledger: ${o.news}` : ''}\n     → ${st ? `${st.move} ${st.person != null ? sim.agents[st.person].name : ''}${st.place ? ' @ ' + st.place : ''}: ${st.text}` : '(none)'}  [${((Date.now() - t0) / 1000).toFixed(1)} s]`);
    }
  }
}

if (!only || only === 'joins') {
  let ok = 0;
  for (const c of C.joins) {
    const v = await joinVerdict(c.dialogue, c.asker, c.asked, c.aim, { seed });
    ok += v === c.verdict;
    console.log(`${v === c.verdict ? '  ' : '✗ '}${c.asker} → ${c.asked}: ${v}${v === c.verdict ? '' : ` (marked ${c.verdict})`}${c.made_up ? ' (made up)' : ''}`);
  }
  console.log(`joins: ${ok}/${C.joins.length}`);
}

if (!only || only === 'act') {
  const aims = ['talk less with trader about Piers', 'punish Wat Hale about oats', 'investigate the salt cart\'s owner and gather evidence', 'make Lettice Ashby answer for the missing grain',
    'remind Tax Collector Lettice Ashby about tax payment', 'not jump off at half a dozen straw dogs yet', 'be gone east before Martinmas', 'pay Wat tax', 'warn others about strangers', 'talk Piers slower when upset'];
  for (const a of aims) { const t0 = Date.now(), r = await actionable(a, { seed }); console.log(`${r.ok ? 'rides  ' : 'dropped'} ${a}  — ${r.reason}  [${((Date.now() - t0) / 1000).toFixed(1)} s]`); }
}
