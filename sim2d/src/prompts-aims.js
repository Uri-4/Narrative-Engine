// The personal-goal ask's prompts the tests chose (tests/fair/PLAN.md), the switch MIND.aimPrompt: null keeps the old prompt
// (minds.js personalFrom), 'r2' the aims test's chosen round (held out: 14 right of 39, the old prompt 3: kinds of aim listed),
// 's1' stage 2's round (the story behind the belief in prose, the kinds put as a principle: 13 of 71 held out, r2 14). Which is
// the default is Uri's fork (a list of kinds of aim against his rule of no lists), 27 Oct. Copied from tests/fair/prompts-aims/r2.mjs
// and tests/fair/prompts-stage2/s1.mjs, unchanged; f is personalFacts. The answer's extra field (change) is dropped after.
export const AIM_FORMAT = { type: 'object', properties: { change: { type: 'string' }, aim: { type: 'string' }, needs_others: { type: 'boolean' } }, required: ['change', 'aim', 'needs_others'] };
export const AIM_PROMPTS = {
  r2: (f) => {
  return [{ role: 'user', content:
    `# ${f.name}, a villager of Ashwick\n- Temperament: ${f.temperament}.${f.alignment ? ' ' + f.alignment : ''}\n` + (f.mood ? `- Just now: ${f.mood}\n` : '') +
    (f.memory ? `- Lately: ${f.memory}\n` : '') + `- ${f.A} holds that ${f.holds}.\n\n` +
    `# The question\nDoes this make ${f.A} want something in Ashwick to change, enough to act? Most things a villager hears, they let be.\n\n` +
    `# Answer\n- change: what ${f.A} wants to be different in Ashwick because of it, in one plain sentence; or "none".\n` +
    `- aim: what ${f.A} sets out to bring about, 4 to 10 words starting with a verb and naming the person, household, creature or thing ` +
    `it is about. It must be a change someone could see come about or fail: make someone pay, stop, answer, give back or leave; clear a ` +
    `name or show a wrong; find, get, keep or give something; stop a harm; make a match. Listening, watching, discussing, telling, ` +
    `asking or learning more are not aims. If change is "none", aim is "none".\n` +
    `- The aim answers to what ${f.A} holds, and nothing more: someone is made to pay or answer only for a wrong it names; someone it ` +
    `shows in need is helped, not blamed; plain news with no wrong or need in it is "none".\n` +
    `- needs_others: does it need several villagers together?` }];
},
  s1: (f) => {
  const A = f.A, account = [`${f.name} is a villager of Ashwick, ${f.temperament}.`, f.alignment, f.mood ? `Just now ${A} is ${f.mood}.` : '',
    f.memory ? `Lately: ${f.memory}` : '', `${A} holds that ${f.holds}.`, f.story ? f.story.replace(/\byou\b/g, A).replace(/\bYou\b/g, A).replace(/\byour\b/g, `${A}'s`) : '',
    f.seem || ''].filter(Boolean).join(' ');
  return [{ role: 'user', content: `# ${f.name}\n${account}\n\n` +
    `# The question\nDoes this make ${A} want something in Ashwick to change, enough to act? Most things a villager hears, they let be.\n\n` +
    `# Answer\n- change: what ${A} wants to be different in Ashwick because of it, in one plain sentence; or "none".\n` +
    `- aim: what ${A} sets out to bring about, 4 to 10 words starting with a verb and naming whom or what it is about: a change in ` +
    `someone's doings, standing or goods, or in the village, that others could see come about or fail. Talk, watching and finding out ` +
    `more are not aims. If change is "none", aim is "none".\n` +
    `- The aim answers to what ${A} holds, and nothing more: no one is blamed for a wrong it does not name, and one it shows in need ` +
    `is not blamed for the need.\n- needs_others: does it need several villagers together?` }];
},
};
