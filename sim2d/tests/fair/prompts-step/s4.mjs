// round s4 (10 Nov, the step read; tests/minds/threatread, where it is 'after'): of 359 plans read as a threat in the l10 runs most
// only demanded or confronted. Three changes to today's prompt. The threat's line loses its purposes (hand over grain, keep quiet,
// obey), which drew in any plan about grain or silence, and confronting takes in a demand made in words. The reader is asked first,
// before the move, whether the plan's own words name a blade or force (the first field of its answer). The want comes after the
// plan, as in s1.
const THREAT = '- threaten: force {person} at knifepoint to {about} (hand over grain, keep quiet, or obey you): they may give way or stand firm';
const sub = (p, a, b) => { if (!p.includes(a)) throw new Error('line not in the prompt: ' + a); return p.replace(a, b); };
export function compose(c, aim = true) {
  let p = sub(c.readPrompt, THREAT, '- threaten: hold a blade to {person}, or lay hands on them, to make them do as you say: they may give way or stand firm');
  p = sub(p, '- confront: confront {person} about {about}', '- confront: confront {person} about {about}, or demand it of them, in words alone, no weapon drawn');
  p = sub(p, '(talking with someone to help them is not confronting them)', '(talking with someone to help them is not confronting them; a demand made in words is confronting, and it is threatening only where a blade, a blow or a threat is named)');
  const who = p.match(/\n(.+) means to: "/)[1];
  p = sub(p, 'move: which kind of step it is', `blade: whether the words of what ${who} means to do name a blade, a knife, a blow, laying hands on someone or threatening them: yes or no; move: which kind of step it is`);
  return p.replace(/\n\n(.+) wants: (.+)\.\n(.+ means to: ".*")\n/s, aim ? '\n\n$3\n(In the end $1 wants: $2. The step is what they mean to do now.)\n' : '\n\n$3\n');
}
export const format = f => ({ ...f, properties: { blade: { type: 'string', enum: ['yes', 'no'] }, ...f.properties }, required: ['blade', ...f.required] });
