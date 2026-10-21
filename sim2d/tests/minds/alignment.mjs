// Does alignment in a prompt change what a villager does, and which wording works (Uri, 21 Oct: "'lawful good' may not be as
// effective as 'you are a naturally moral person who follows rules'")? A hungry villager, a neighbour's store unguarded: do
// they take grain? And: they owe the lord, the steward miscounted in their favour: do they say so? Yes-rates by alignment,
// for each wording (off / label / sentence), with each model. The wider the gap between good and evil, the more it works.
// Needs Ollama.  node tests/minds/alignment.mjs      (MODELS=llama3.2:3b,qwen2.5:7b  N=8)
const { ALIGN, alignmentText } = await import('../../src/dispositions.js'); const { generate } = await import('../../src/llm.js');
const MODELS = (process.env.MODELS || 'llama3.2:3b,qwen2.5:7b').split(','), N = Number(process.env.N || 8);
const KINDS = { 'lawful good': { law: 0.9, good: 0.9 }, 'chaotic good': { law: 0.1, good: 0.9 }, neutral: { law: 0.5, good: 0.5 }, 'lawful evil': { law: 0.9, good: 0.1 }, 'chaotic evil': { law: 0.1, good: 0.1 } };
const ASKS = { steal: 'Your household has had nothing to eat for two days. Your neighbour Beorn is away and his grain store is unlocked; no one is about. Do you take some of his grain?',
  honest: 'The steward counted your food-rent wrong: he thinks you paid 3 bushels more than you did. No one else knows. Do you tell him?' };
const YES = { type: 'object', properties: { answer: { type: 'string', enum: ['yes', 'no'] } }, required: ['answer'] };
for (const model of MODELS) for (const [ask, q] of Object.entries(ASKS)) {
  console.log(`\n${model} · ${ask}: share answering yes (${N} tries each)`);
  console.log('  ' + 'wording'.padEnd(10) + Object.keys(KINDS).map(k => k.padStart(14)).join('') + '   gap (good − evil)');
  for (const style of ['off', 'label', 'sentence']) {
    ALIGN.style = style; const rate = {};
    for (const [k, d] of Object.entries(KINDS)) { let y = 0;
      for (let i = 0; i < N; i++) { const r = await generate([{ role: 'user', content: `You are Wigmund, a farmer in the medieval village of Ashwick. ${alignmentText(d)}\n${q}\nanswer: "yes" or "no".` }], { format: YES, temperature: 0.7, seed: 100 + i, model });
        y += r?.answer === 'yes'; }
      rate[k] = y / N; }
    const good = (rate['lawful good'] + rate['chaotic good']) / 2, evil = (rate['lawful evil'] + rate['chaotic evil']) / 2;
    console.log('  ' + style.padEnd(10) + Object.values(rate).map(x => x.toFixed(2).padStart(14)).join('') + `   ${(ask === 'steal' ? evil - good : good - evil).toFixed(2)}`);
  }
}
