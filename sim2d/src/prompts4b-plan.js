// (copied from tests/fair/prompts4b/plan-r0.mjs, 3 Nov, as tested: E)
// round 0 (26 Oct): the planner's facts put for qwen3.5 ("#" sections, the person in the second person, the choice spelled out, the
// rules last), its makers' sampling at the planner's temperature
export const sampling = { temperature: 0.3, top_p: 0.8, top_k: 20, presence_penalty: 0, repeat_penalty: 1.0 };
export function compose(f) {
  const A = f.A, rows = f.rows.filter(([, x]) => x).map(([k, x]) => `- ${k}: ${x}`).join('\n');
  return [
    { role: 'system', content: `You decide what one villager of Ashwick does next. You are not writing talk: you choose one deed or one visit.` },
    { role: 'user', content:
      `# Ashwick, ${f.now}\nOnly Ashwick exists: its people, households, grain, land, goods and animals. No town, market, court or outside help.\n` +
      `- People: ${f.people}\n` + (f.animals ? `- Animals: ${f.animals}\n` : '') + (f.you ? `- Also here: ${f.you}, not of the village\n` : '') +
      (f.gone ? `- Gone for good: ${f.gone}\n` : '') + (f.food ? `- ${f.food}\n` : '') +
      `\n# ${f.name}, ${f.role}\n${rows}\n\n` +
      `# Decide\nWhat does ${A} do next, toward: ${f.aim}?\n` +
      `- One plain thing ${A} can do now, in Ashwick, to or with someone or something named above.\n` +
      `- Either going to someone to talk with them, or doing something to someone or something here.\n` +
      (f.lead ? `- ${A} leads a group: to have a member act, ${A} goes and tells them. Members named in the action come along. ${A} may also act against anyone.\n` : '') +
      (f.call ? `- ${A} may also call all who will come to gather, naming a place in the village and an hour.\n` : '') +
      `- How ${A} does it (gently, firmly, in anger) goes in the words.\n- Not the same as the last two steps unless it is plainly working.\n\n` +
      `# Answer\nreason: one sentence: what stands in the way, and what would get past it.\n` +
      `action: what ${A} does, at most 15 words, naming who or what it is aimed at${f.lead ? ' and any members who come' : ''}; or "stop" if nothing more can be done.` },
  ];
}
