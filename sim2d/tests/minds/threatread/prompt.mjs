// No model. The reader's prompt as the sim builds it (minds.js planReadPrompt) is the wording that was tested ('alone' in read.mjs),
// and with MIND.readBlade off it is the prompt the l10 runs logged, word for word.
//   node tests/minds/threatread/prompt.mjs
import { readFileSync } from 'fs';
import assert from 'assert';
const { MIND, planReadPrompt } = await import('../../../src/minds.js');
const here = new URL('.', import.meta.url).pathname, C = JSON.parse(readFileSync(here + 'cases.json', 'utf8'));
const sub = (p, a, b) => { assert(p.includes(a), 'line not in the logged prompt: ' + a); return p.replace(a, b); };
const alone = p => {   // read.mjs 'alone', spelled out
  p = sub(p, '- threaten: force {person} at knifepoint to {about} (hand over grain, keep quiet, or obey you): they may give way or stand firm', '- threaten: hold a blade to {person}, or lay hands on them, to make them do as you say: they may give way or stand firm');
  p = sub(p, '- confront: confront {person} about {about}', '- confront: confront {person} about {about}, or demand it of them, in words alone, no weapon drawn');
  p = sub(p, '(talking with someone to help them is not confronting them)', '(talking with someone to help them is not confronting them; a demand made in words is confronting, and it is threatening only where a blade, a blow or a threat is named)');
  const who = p.match(/\n(.+) means to: "/)[1];
  p = sub(p, 'move: which kind of step it is', `blade: whether the words of what ${who} means to do name a blade, a knife, a blow, laying hands on someone or threatening them: yes or no; move: which kind of step it is`);
  return p.replace(/\n\n(.+) wants: (.+)\.\n(.+ means to: ".*")\n/s, '\n\n$3\n');
};
let n = 0;
for (const set in C) for (const c of C[set]) {
  const p = c.prompt, menu = Object.fromEntries([...p.matchAll(/^- (\w+): (.*)$/gm)].filter(m => m[1] !== 'none').map(m => [m[1], m[2]]));
  const [, name, aim] = p.match(/\n\n(.+) wants: (.+)\.\n.+ means to: "/s), action = p.match(/ means to: "(.*)"\n\nmove: /s)[1], first = p.match(/as a plain command to (.+?), starting/)[1];
  MIND.readBlade = false; assert.equal(planReadPrompt({ menu, name, first, aim, action }), p, `${c.id}: off, not the logged prompt`);
  MIND.readBlade = true; assert.equal(planReadPrompt({ menu, name, first, aim, action }), alone(p), `${c.id}: on, not the tested wording`);
  n++;
}
console.log(`ok: ${n} prompts, off = as logged, on = as tested`);
