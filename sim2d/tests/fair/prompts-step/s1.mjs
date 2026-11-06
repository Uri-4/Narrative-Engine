// round s1 (6 Nov, the step read, tests/fair/PLAN.md): today's prompt (minds.js planRead) with the deed read by its own words.
// Today's puts what the villager wants before what they do and asks for the step "by what is meant": the 4B read "goes to Dunstan
// to talk" as a threat when the aim was to threaten Ordgar, and "marches to the forge to demand answers" as knifepoint (11 of 48
// deeds made violent). Here the deed comes first, and the want after it, only as why.
export function compose(c) {
  const p = c.readPrompt, cut = p.indexOf('\n\n', p.indexOf('- none:')), menu = p.slice(0, cut);
  const name = (p.match(/\n(.+?) wants: /) || [])[1] || 'they', first = name.split(' ')[0];
  const tail = p.slice(p.indexOf('\nmove: ') + 1);
  return `${menu}\n\nWhat ${name} does: "${c.action}"\n(${first} does it because ${first} wants: ${c.aim}. That is only why; read the step from what ${first} does.)\n\n` +
    tail.replace('by what is meant', 'by what the words of the deed say is done');
}
