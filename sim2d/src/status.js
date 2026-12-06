// A tag over a villager's head: what they are visibly doing or suffering, in one word (Uri, 12 Nov: "[Stealing] [Hungry]
// [Convincing] [Fighting]"). Drawing only: it reads what the sim already holds and decides nothing.
// PLACEHOLDER, Uri's to set: the words, which wins when several hold, and how long a deed just done still shows.
// OPEN (Uri's): a tag shows to the player whether or not they could know it. "Stealing" over a thief no one saw is told to you.
export const STATUS = {
  on: true,
  after: 30,   // game minutes a deed just done (a theft: over in a moment) still shows
};
const DOING = { convince: 'Convincing', ask: 'Asking', confront: 'Confronting', tell: 'Telling', question: 'Questioning', order: 'Ordering',
  steal_grain: 'Stealing', threaten: 'Threatening' };
const word = move => DOING[move] || (move[0].toUpperCase() + move.slice(1).replace(/_/g, ' '));

export function statusOf(sim, a) {
  if (!STATUS.on || !a || a.gone) return null;
  if (a.fight) return 'Fighting';
  if (a.steer?.key === 'flee') return 'Fleeing';
  if (a.act?.deed) return word(a.act.deed);   // a deed with a party, under way (world.js)
  const st = sim.mind?.[a.id]?.goal?.step;    // their step (minds.js takeStep): open while they go to do it
  if (st?.move && st.move !== 'done') {
    // (Uri, 12 Nov: "[Finding]") on their way to the one the step is with (village.js a.seek), and not yet in talk: finding them.
    // The step's own word once they are in talk
    if (st.status === 'open') return a.seek && !a.busy ? 'Finding' : word(st.move);
    if (st.deed && st.done != null && sim.t - st.done <= STATUS.after) return word(st.move);
  }
  if (a.seek && !a.busy) return 'Finding';   // (one who comes along on another's step: after them)
  if (sim.population?.sick?.[a.id]) return 'Sick';
  const F = sim.food;   // hungry as food.js has it: went short today, or hunger built up
  if (F && ((F.fed?.[a.id] ?? 1) < 1 || (F.hunger?.[a.id] || 0) >= 0.1)) return 'Hungry';
  return null;
}
export const statusColor = s => s === 'Fighting' || s === 'Fleeing' || s === 'Threatening' ? '#ff7b6b' : s === 'Hungry' || s === 'Sick' ? '#e8c45a' : '#9fd0ff';
