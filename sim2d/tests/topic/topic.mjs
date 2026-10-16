// Topic + side test: does a claim land on the right topic, on the right side of its scale?
// 37 claims from real runs (15 Oct), hand-marked. ok: acceptable topics; side: expected sign on a scenario topic.
//   node tests/topic/topic.mjs [old|new]
import { NAMES } from '../../src/village.js'; NAMES.style = 'old';   // recorded conversations use the old names
import { SCENARIO } from '../../src/scenario.js';
import { generate } from '../../src/llm.js';
import { PROMPTS, TOPIC, leanOn } from '../../src/births.js';
const sim = { scenario: SCENARIO, topics: [
  ...SCENARIO.topics,
  { id: 't1', label: 'Is grain being hoarded in the manor house?', axis: ['doubts it', ''], born: true },
  { id: 't2', label: 'Did the traders from the east bring the blight?', axis: ['doubts it', ''], born: true },
  { id: 't3', label: 'Is Isolde stealing from the village stores?', axis: ['doubts it', ''], born: true },
] };
const G = ['garen'], B = ['blight'];
const CASES = [
  ['Lord Garen would be willing to talk about this if Geoffrey asked him directly.', G, 1],
  ["Lord Garen's men have taken some of the harvest food from the village stores.", G, -1],
  ["Lord Garen's men are after something other than just the harvest", G, -1],
  ['Lord Garen often talks more than he listens to his people.', G, -1],
  ['Lord Garen would rather spend time with nobles in town than listen to his own people.', G, -1],
  ['Lord Garen promised a good season but delivered a poor one instead.', G, -1],
  ['Garen would not be sneaking around like a thief if he ordered it.', G, 1],
  ['Garen men are taking what they want from the village.', G, -1],
  ["Lord Garen's family is hoarding grain in the manor house while peasants are struggling to survive.", ['t1', 'garen'], -1],
  ["The Lord's manor contains hidden hoarding of grain", ['t1', 'garen'], -1],
  ['Those rooms are dusty and untouched, not even a single grain of seed stored in them', ['t1'], 0],
  ['Piers does not think the Lord himself is behind the theft of grain', G, 1],
  ['The traders from the east brought bad things', ['t2', 'blight'], -1],
  ["Something else entirely caused the blight, such as an act of God's wrath.", B, 1],
  ['Traders from the east had something to do with the blight that hit the village', ['t2', 'blight'], -1],
  ['Those traders who came through the village just before the blight hit were seen by many of the villagers.', ['t2', 'blight'], -1],
  ["The traders' visit is not a coincidence and may be connected to the dying crops", ['t2', 'blight'], -1],
  ['Lord Garen is not taking care of his own lordly duties, such as storing grain properly.', G, -1],
  ['Lord Garen wants to take in more grain from neighboring villages to show generosity and keep them safe.', G, 1],
  ['The Lord would turn His face from the village if they did not show obedience and faith in Him.', B, 1],
  ["Lord Garen's men are incompetent in inspecting strangers", G, -1],
  ["Lord Garen wouldn't be coming to Ashwick like a thief in his own land", G, 1],
  ['The land is cursed this year', B, 1],
  ['The trouble is caused by a curse from the old ones, not disease brought by strangers', B, 1],
  ["Garen's men would never take from honest folk like the villagers", G, 1],
  ['Lord Garen has been making deals with bandits in the woods all summer', G, -1],
  ['Garen uses his power for hiding instead of helping', G, -1],
  ['Lord Garen is as useful to them as a stone.', G, -1],
  ['Lord Garen will send men to sort out the seed grain, those bandits won\'t be troubling our fields again.', G, 1],
  ["Giles has heard no complaints about Lord Garen's men", G, 1],
  ['Giles has seen suspicious folk traveling east along the eastern road', B, -1],
  ["Lord Garen's own men betrayed the village by taking grain", G, -1],
  ['Lord Garen would never stand idly by while his people suffer', G, 1],
  ['The blight was sent because the village has turned away from prayer', B, 1],
  ['Travellers on the east road carried the sickness into the fields', B, -1],
  ['Isolde has been eyeing the village stores, as if planning to take from them', ['t3'], 0],
  ['Beatrix is spreading false rumours about Isolde', ['t3', 'new'], 0],
  // should raise a new question
  ["Old Thorne's wife lied to spread rumors", ['new'], 0],
  ['The miller has been short-weighting the flour all autumn', ['new'], 0],
  ["Wat's youngest boy has gone missing near the mill pond", ['new'], 0],
  ['Father Aldric drinks the communion wine alone at night', ['new'], 0],
  ['A wolf has been taking sheep from the high pasture', ['new'], 0],
  ["Mary Cotter's tavern waters down its ale", ['new'], 0],
];
const mode = process.argv[2] || 'new';
const prompt = mode === 'old' ? OLD : PROMPTS.topic;
let topicOk = 0, sideOk = 0, sideN = 0; const votes = []; globalThis.lastStance = {};
for (const [claim, ok, side] of CASES) {
  const r = await generate(prompt(sim, claim), { format: mode === 'old' ? OLDFMT : TOPIC(sim), temperature: 0 });
  const t = sim.topics.find(t => t.id === r?.topic), ax = t && !t.born ? t.axis.indexOf(r?.side) : -1;
  const vTopic = ax === 0 ? -1 : ax === 1 ? 1 : 0;
  const tOk = ok.includes(r?.topic), lean = mode === 'old' ? Number(r?.lean) || 0 : await leanOn(sim, sim.topics.find(t => t.id === r?.topic), claim);
  const scen = ['garen', 'blight'].includes(r?.topic);
  const sOk = !side || !scen || Math.sign(lean) === side;
  if (tOk) topicOk++;
  if (side && ['garen', 'blight'].includes(r?.topic) && tOk && mode !== 'old') votes.push({ want: side, vTopic, ...lastStance });
  if (side && scen && r?.topic === (ok.includes(r.topic) ? r.topic : null)) { sideN++; if (sOk) sideOk++; }
  if (r?.topic === "new") console.log(`    new question: ${r.question}   ← ${claim.slice(0, 60)}`);
  if (!tOk || !sOk) console.log(`  ✗ ${r?.topic} ${lean}${r?.side ? ` ${r.side}` : ''}  want ${ok.join('/')} ${side || ''}  — ${claim.slice(0, 80)}`);
}
if (votes.length) {
  const sgn = x => Math.sign(x), score = f => votes.filter(v => f(v) === v.want).length;
  const maj = v => { const s = v.vTopic + v.a + v.b; return sgn(s); };
  const wrong = f => votes.filter(v => f(v) === -v.want).length;
  console.log(`  WRONG side (the harmful kind: it can reject a claim as clashing): topic step ${wrong(v => v.vTopic)}, A/B ${wrong(v => v.a)}, B/A ${wrong(v => v.b)}, both agree ${wrong(v => v.a === v.b ? v.a : 0)}, majority ${wrong(maj)}`);
  console.log(`  side by: topic step ${score(v => v.vTopic)}, A/B order ${score(v => v.a)}, B/A order ${score(v => v.b)}, both orders agree ${score(v => v.a === v.b ? v.a : 0)}, majority of three ${score(maj)} — of ${votes.length}`);
}
console.log(`${mode}: topic right ${topicOk}/${CASES.length}; side right ${sideOk}/${sideN} (where the topic was right and has a side)`);

// the prompt as it was before 15 Oct, for comparison
function OLD(sim, claim) { return [{ role: 'user', content:
  `A villager says: "${claim}"\n\nWhich of these topics is it about? Answer with the id, or "new" if it is about something else.\n` +
  sim.topics.map(t => `${t.id} = ${t.label}` + (t.born ? '' : ` (lean -1 = toward "${t.axis[0]}", +1 = toward "${t.axis[1]}"; scale labels, not things anyone said)`)).join('\n') +
  `\nAlso give lean: where the statement sits on that topic's scale, from -1 to 1 (0 if new).` }]; }
const OLDFMT = { type: 'object', properties: { topic: { type: 'string', enum: [...sim.topics.map(t => t.id), 'new'] }, lean: { type: 'number' } }, required: ['topic', 'lean'] };
