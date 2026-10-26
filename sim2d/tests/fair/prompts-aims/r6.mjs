// round 6 (26 Oct, aims test; the last under the cap): r2 taught by examples instead of a verb list. r1-r5 kept 16-29 of 60 aims
// unfounded whatever rule was added, and the failing aims copy the list's lead ("make someone pay"). Worked examples use names from
// outside Ashwick so none are copied; two of the five answer "none". Right out of 60 (nones counted): r1 7B 35, r2 4B 31.
// was round 2: r1 plus "the aim answers to what is held". r1's fails were mostly aims punishing a wrong the belief
// never names ("make Aldred pay" when Aldred is going hungry). Everything else as r1.
// was round 1: from the ground up. "#" sections; what an aim is said plainly, with what is not one; "none" made an
// ordinary answer; the wanted change asked before the aim (the answer's fields in that order). Read by aims.mjs: the sim reads only
// aim and needs_others, so the extra field is dropped after.
export const sampling = null;   // (the planner's own: temperature 0)
export const format = { type: 'object', properties: { change: { type: 'string' }, aim: { type: 'string' }, needs_others: { type: 'boolean' } }, required: ['change', 'aim', 'needs_others'] };
export function compose(f) {
  return [{ role: 'user', content:
    `# ${f.name}, a villager of Ashwick\n- Temperament: ${f.temperament}.${f.alignment ? ' ' + f.alignment : ''}\n` + (f.mood ? `- Just now: ${f.mood}\n` : '') +
    (f.memory ? `- Lately: ${f.memory}\n` : '') + `- ${f.A} holds that ${f.holds}.\n\n` +
    `# The question\nDoes this make ${f.A} want something in Ashwick to change, enough to act? Most things a villager hears, they let be.\n\n` +
    `# Answer\n- change: what ${f.A} wants to be different in Ashwick because of it, in one plain sentence; or "none".\n` +
    `- aim: what ${f.A} sets out to bring about, 4 to 10 words starting with a verb, naming whom or what it is about, a change ` +
    `someone could see come about or fail; or "none". Listening, watching, discussing, telling, asking or learning more are not aims.\n\n` +
    `# How others answered (not Ashwick folk)\n` +
    `- Holds that Brand moved the boundary stone into his neighbour's strip: aim "make Brand put the boundary stone back".\n` +
    `- Holds that Ricola's children have had no bread for days: aim "get bread to Ricola's children".\n` +
    `- Holds that foxes took three of the reeve's hens: aim "keep the foxes from the reeve's hens".\n` +
    `- Holds that Cyne was seen at the mill twice this week: aim "none".\n` +
    `- Holds that Osric and his brother argued at the well: aim "none".\n` +
    `The aim answers to what is held and nothing more: no one is blamed for a wrong it does not name.\n\n` +
    `# And\n- needs_others: does it need several villagers together?` }];
}
