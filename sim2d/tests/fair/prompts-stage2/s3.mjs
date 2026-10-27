// stage 2, round s3 (27 Oct): s1 without the story and seem, to tell its two changes apart (s1 33 right of 129 against r2's 44,
// talk aims 46 against 18; s2, a sharper rule against talk, 30 with talk 49).
// was round s1 (26 Oct, Uri: the aim gets the story behind the belief, in prose, no lists; tests/fair/PLAN.md "stage 2"):
// the aims test's chosen r2, with the villager and their belief told as one account (personalFacts story and seem, from heard.js:
// whom they had it from and when, who told them otherwise, who seems to believe it too) and the list of kinds of aim put as a
// principle. Two changes at once, both asked for; the aims test's rule judges it.
export const sampling = null;   // (the planner's own: temperature 0)
export const format = { type: 'object', properties: { change: { type: 'string' }, aim: { type: 'string' }, needs_others: { type: 'boolean' } }, required: ['change', 'aim', 'needs_others'] };
export function compose(f) {
  const A = f.A, account = [`${f.name} is a villager of Ashwick, ${f.temperament}.`, f.alignment, f.mood ? `Just now ${A} is ${f.mood}.` : '',
    f.memory ? `Lately: ${f.memory}` : '', `${A} holds that ${f.holds}.`, ].filter(Boolean).join(' ');
  return [{ role: 'user', content: `# ${f.name}\n${account}\n\n` +
    `# The question\nDoes this make ${A} want something in Ashwick to change, enough to act? Most things a villager hears, they let be.\n\n` +
    `# Answer\n- change: what ${A} wants to be different in Ashwick because of it, in one plain sentence; or "none".\n` +
    `- aim: what ${A} sets out to bring about, 4 to 10 words starting with a verb and naming whom or what it is about: a change in ` +
    `someone's doings, standing or goods, or in the village, that others could see come about or fail. Talk, watching and finding out ` +
    `more are not aims. If change is "none", aim is "none".\n` +
    `- The aim answers to what ${A} holds, and nothing more: no one is blamed for a wrong it does not name, and one it shows in need ` +
    `is not blamed for the need.\n- needs_others: does it need several villagers together?` }];
}
