// round 3 (26 Oct, aims test): r1 with the belief read first. r1/r2 fails were mostly aims punishing a wrong the belief never names;
// r2's rule line moved nothing (7B 34/60 both rounds). So the answer now names whom the belief is about and what kind of thing it
// shows (a wrong, a need, a harm, a match, or plain news) before the change and the aim, the fields in that order.
// was round 1: from the ground up. "#" sections; what an aim is said plainly, with what is not one; "none" made an
// ordinary answer; the wanted change asked before the aim (the answer's fields in that order). Read by aims.mjs: the sim reads only
// aim and needs_others, so the extra field is dropped after.
export const sampling = null;   // (the planner's own: temperature 0)
export const max = 160;   // the extra fields need room
export const format = { type: 'object', properties: { about: { type: 'string' }, shows: { type: 'string', enum: ['a wrong', 'a need', 'a harm', 'a match', 'plain news'] }, change: { type: 'string' }, aim: { type: 'string' }, needs_others: { type: 'boolean' } }, required: ['about', 'shows', 'change', 'aim', 'needs_others'] };
export function compose(f) {
  return [{ role: 'user', content:
    `# ${f.name}, a villager of Ashwick\n- Temperament: ${f.temperament}.${f.alignment ? ' ' + f.alignment : ''}\n` + (f.mood ? `- Just now: ${f.mood}\n` : '') +
    (f.memory ? `- Lately: ${f.memory}\n` : '') + `- ${f.A} holds that ${f.holds}.\n\n` +
    `# The question\nDoes this make ${f.A} want something in Ashwick to change, enough to act? Most things a villager hears, they let be.\n\n` +
    `# Answer\n- about: whom or what the belief is about, by name.\n` +
    `- shows: what it shows of them: "a wrong" they did, "a need" they are in, "a harm" done to them or the village by no one's ` +
    `fault, "a match" to be made, or "plain news".\n- change: what ${f.A} wants to be different in Ashwick because of it, in one plain sentence; or "none".\n` +
    `- aim: what ${f.A} sets out to bring about, 4 to 10 words starting with a verb and naming the person, household, creature or thing ` +
    `it is about. It must be a change someone could see come about or fail: make someone pay, stop, answer, give back or leave; clear a ` +
    `name or show a wrong; find, get, keep or give something; stop a harm; make a match. Listening, watching, discussing, telling, ` +
    `asking or learning more are not aims. A wrong can be made to answer; a need is met; a harm is stopped or ` +
    `made good; plain news is usually "none". If change is "none", aim is "none".\n` +
    `- needs_others: does it need several villagers together?` }];
}
