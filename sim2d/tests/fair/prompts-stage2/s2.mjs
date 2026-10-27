// stage 2, round s2 (27 Oct): s1 with what an aim is put as a deed, not a word. s1 against r2 on 129 tuning asks: passing 33 vs 44;
// unfounded blame halved (23 vs 51), but aims to talk, ask or find out rose (46 vs 18): the story of who told them sends them asking.
// was round s1 (26 Oct, Uri: the aim gets the story behind the belief, in prose, no lists; tests/fair/PLAN.md "stage 2"):
// the aims test's chosen r2, with the villager and their belief told as one account (personalFacts story and seem, from heard.js:
// whom they had it from and when, who told them otherwise, who seems to believe it too) and the list of kinds of aim put as a
// principle. Two changes at once, both asked for; the aims test's rule judges it.
export const sampling = null;   // (the planner's own: temperature 0)
export const format = { type: 'object', properties: { change: { type: 'string' }, aim: { type: 'string' }, needs_others: { type: 'boolean' } }, required: ['change', 'aim', 'needs_others'] };
export function compose(f) {
  const A = f.A, account = [`${f.name} is a villager of Ashwick, ${f.temperament}.`, f.alignment, f.mood ? `Just now ${A} is ${f.mood}.` : '',
    f.memory ? `Lately: ${f.memory}` : '', `${A} holds that ${f.holds}.`, f.story ? f.story.replace(/\byou\b/g, A).replace(/\bYou\b/g, A).replace(/\byour\b/g, `${A}'s`) : '',
    f.seem || ''].filter(Boolean).join(' ');
  return [{ role: 'user', content: `# ${f.name}\n${account}\n\n` +
    `# The question\nDoes this make ${A} want something in Ashwick to change, enough to act? Most things a villager hears, they let be.\n\n` +
    `# Answer\n- change: what ${A} wants to be different in Ashwick because of it, in one plain sentence; or "none".\n` +
    `- aim: what ${A} sets out to bring about, 4 to 10 words starting with a verb and naming whom or what it is about: something done to or for ` +
    `someone or something in Ashwick that others could see come about or fail. Saying, asking, telling, watching or finding out is not ` +
    `an aim: what ${A} would do once they know is. If change is "none", aim is "none".\n` +
    `- The aim answers to what ${A} holds, and nothing more: no one is blamed for a wrong it does not name, and one it shows in need ` +
    `is not blamed for the need.\n- needs_others: does it need several villagers together?` }];
}
