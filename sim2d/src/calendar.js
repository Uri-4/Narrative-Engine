// Ashwick's calendar (Uri, 23 Oct: "don't write on day N, use in-game time. if there's no in-game time build it"). Time told as a
// villager tells it: the weekday and the part of the day, how long ago, and Martinmas, the feast the food-rent falls due on. Day 0
// is a Monday (village.js: weekday 6 is Sunday, mass). A moment in a text is kept as a mark (at(t)) and worded when it's read,
// from then (timed): "yesterday evening" on the day after, "on Tuesday" later that week, "last week, on Tuesday" after it.
export const CAL = { season: 'late autumn', martinmas: 14 };   // (food.js sets the feast's day: --martinmas)
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const day = t => Math.floor(t / 1440), hour = t => Math.floor(t / 60) % 24;
// the part of the day: [as a noun ("Tuesday morning"), after "this"/"yesterday" ("yesterday evening")]
const part = t => { const h = hour(t);
  return h < 5 ? ['night', 'night'] : h < 7 ? ['dawn', 'at dawn'] : h < 11 ? ['morning', 'morning'] : h < 13 ? ['midday', 'at midday']
    : h < 17 ? ['afternoon', 'afternoon'] : h < 21 ? ['evening', 'evening'] : ['night', 'night']; };
export const weekday = t => DAYS[day(t) % 7];
// now, as said at the head of a prompt: "Tuesday morning, late autumn; Martinmas, when the food-rent is due, is in 13 days"
export function nowText(t) {
  const d = CAL.martinmas - day(t);
  return `${weekday(t)} ${part(t)[0]}, ${CAL.season}; ` + (d > 1 ? `Martinmas, when the food-rent is due, is in ${d} days` : d === 1 ? 'Martinmas is tomorrow'
    : d === 0 ? 'today is Martinmas' : `Martinmas was ${-d === 1 ? 'yesterday' : `${-d} days ago`}`);
}
// when t was, seen from now: "this morning", "last night", "yesterday evening", "on Tuesday afternoon", "on Martinmas", "last week,
// on Friday", "three weeks ago"
export function ago(t, now) {
  const d = day(now) - day(t), [noun, after] = part(t), feast = day(t) === CAL.martinmas;
  if (d <= 0) return now - t < 90 ? 'just now' : noun === 'night' ? (hour(t) < 5 ? 'in the night' : 'tonight') : after.startsWith('at') ? `${after} today` : `this ${after}`;
  if (d === 1) return noun === 'night' ? (hour(t) < 5 ? 'in the night before last' : 'last night') : after.startsWith('at') ? `yesterday ${after}` : `yesterday ${after}`;
  if (d < 7) return feast ? `on Martinmas${noun === 'night' ? ', at night' : ''}` : `on ${weekday(t)} ${noun === 'dawn' || noun === 'midday' ? `at ${noun}` : noun}`;
  if (d < 14) return feast ? 'on Martinmas' : `last week, on ${weekday(t)}`;
  const w = Math.round(d / 7); return `${['', '', 'two', 'three', 'four', 'five', 'six'][w] || w} weeks ago`;
}
// a moment kept in a text, to be worded when it's read
export const at = t => `⟨${t}⟩`;
// a text with its moments worded from now (one opening a sentence capitalized: "Yesterday evening you...")
export const timed = (text, now) => (text || '').replace(/(?:\bOn )?⟨(\d+)⟩,?/g, (m, t, off, all) => {
  const w = ago(+t, now); return /^\s*$|[.!?]\s*$/.test(all.slice(0, off)) ? w[0].toUpperCase() + w.slice(1) : w; });
