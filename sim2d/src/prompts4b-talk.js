// The 4B voice's talk prompt, as tuned (tests/fair/PLAN.md "actionable talk", round 4; held out 26 Oct: actionable minus odd
// claims 39 over 48 talks, against the 3B's 15). Copied from tests/fair/prompts4b/talk-r4.mjs, which keeps the rounds' notes.
// round 4 (26 Oct, actionable talk): r3 with the "you" rule said for telling the other what they did too. r3 missed the third-person
// guard (5 lines, e.g. Frideswide telling Wynflaed what "Wynflaed" did).
// was round 3: r2 plus "who asked whom is not news". r2: A 28, O 3, score 25 (r1 18, r0 18, 3B 8), guards
// held; most of what is left is talk of who asked whom about what ("Leofrun asking Aldred about Edric").
// was round 2: r1 with what is said tied to what each knows, and "by name" kept to those not there. r1 (A-O):
// actionable 24 (r0 19, 3B 9) but odd claims 6 (r0 1), score level at 18; guards missed (as asked 19/24, third person 4).
// was round 1: r0 with plain, named speech asked of every talk, errands
// too. r0: 18/105 claims actionable (3B 9/107); the rest hedges ("there's more to it", "I won't say").
// was round 0: the talk's facts put the way qwen3.5 took the chat prompt best ('q': short "#" sections, the rules last), its makers' sampling
export const sampling = { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5, repeat_penalty: 1.0 };
const part = p => [`## ${p.name}`, `${p.name} is ${p.who}`,
  p.thoughts ? `Privately on ${p.name}'s mind (never said outright; it shapes what ${p.name} says, notices and blames): ${p.thoughts}` : '',
  p.retell, p.nameLine, p.mind, p.age].filter(Boolean).join('\n');
export function compose(f) {
  const A = f.A.name, B = f.B.name;
  return [
    { role: 'system', content: `# Ashwick\n${f.world}\n\n# Your task\nWrite what two villagers of Ashwick say to each other. Each speaks only from their own mind, below.` },
    { role: 'user', content: `# The two\n${part(f.A)}\n\n${part(f.B)}\n\n` + (f.told ? `# Talk going round\n${f.told} Either may take it up, add to it, twist it or push back, as suits them.\n\n` : '') +
      `# Now\n` + (f.step ? `${f.aName} has come to ${f.bName} ${f.place} to ${f.step}. ${A} says so plainly at once; ${B} answers as ${B} would.` : `${f.aName} and ${f.bName} meet ${f.place}. They talk about ${f.topic}.`) +
      `\n\n# Rules\n- Exactly ${f.lines} lines, taking turns, ${A} first.\n- Each line: "Name: words". Spoken words only: no actions, no narration, no quotation marks.\n` +
      `- Each speaks to the other as "you", never "${B}"/"${A}" or "she"/"he" for the one in front of them, also when telling them what they ` +
      `did ("you were at the mill", not "${B} was at the mill").\n` +
      `- One or two short sentences a line, plain speech of a villager in the year 1000.\n` +
      `- Each answers what the other just said, from what they hold.\n` +
      `- Each says what they hold plainly, naming those not there: who did what, who saw what, who is short of what, whom they blame. ` +
      `What they say happened is what their own mind above holds; a new suspicion is said as a suspicion. Not "there's more to it", ` +
      `"I won't say", "something's going on": say the thing, or refuse outright. ` +
      `That someone asked someone something is not news: say what it is about, what was done or who lacks what.\n` +
      (f.nudge && !f.step ? `- Neither only repeats what they already hold; a new thought of their own, they say.\n` : '') },
  ];
}
