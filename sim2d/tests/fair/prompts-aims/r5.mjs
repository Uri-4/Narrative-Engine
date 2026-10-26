// round 5 (26 Oct, aims test): r4 with the acting question asked neutrally. r4's "Most of the time no" made both models say none to
// nearly everything (4B 60/60, 7B 56/60, hogs and the empty larder among them).
// was round 4: r2 with acting asked first, as its own yes/no. Scored with right nones counted (from r3 on, all rounds
// re-scored): r1 7B 35/60, r2 4B 31/60 best; the 4B gains by saying "none", the 7B almost never does. One change from r2.
// was round 2: r1 plus "the aim answers to what is held". r1's fails were mostly aims punishing a wrong the belief
// never names ("make Aldred pay" when Aldred is going hungry). Everything else as r1.
// was round 1: from the ground up. "#" sections; what an aim is said plainly, with what is not one; "none" made an
// ordinary answer; the wanted change asked before the aim (the answer's fields in that order). Read by aims.mjs: the sim reads only
// aim and needs_others, so the extra field is dropped after.
export const max = 120;
export const sampling = null;   // (the planner's own: temperature 0)
export const format = { type: 'object', properties: { acts: { type: 'boolean' }, change: { type: 'string' }, aim: { type: 'string' }, needs_others: { type: 'boolean' } }, required: ['acts', 'change', 'aim', 'needs_others'] };
export function compose(f) {
  return [{ role: 'user', content:
    `# ${f.name}, a villager of Ashwick\n- Temperament: ${f.temperament}.${f.alignment ? ' ' + f.alignment : ''}\n` + (f.mood ? `- Just now: ${f.mood}\n` : '') +
    (f.memory ? `- Lately: ${f.memory}\n` : '') + `- ${f.A} holds that ${f.holds}.\n\n` +
    `# The question\nDoes this make ${f.A} want something in Ashwick to change, enough to act? Most things a villager hears, they let be.\n\n` +
    `# Answer\n- acts: does this give ${f.A} something to set out to do?\n- change: what ${f.A} wants to be different in Ashwick because of it, in one plain sentence; or "none".\n` +
    `- aim: what ${f.A} sets out to bring about, 4 to 10 words starting with a verb and naming the person, household, creature or thing ` +
    `it is about. It must be a change someone could see come about or fail: make someone pay, stop, answer, give back or leave; clear a ` +
    `name or show a wrong; find, get, keep or give something; stop a harm; make a match. Listening, watching, discussing, telling, ` +
    `asking or learning more are not aims. If acts is false, change and aim are "none".\n` +
    `- The aim answers to what ${f.A} holds, and nothing more: someone is made to pay or answer only for a wrong it names; someone it ` +
    `shows in need is helped, not blamed; plain news with no wrong or need in it is "none".\n` +
    `- needs_others: does it need several villagers together?` }];
}
