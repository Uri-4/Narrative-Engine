// Who told you what (Uri, 26 Oct: "a node should know from talk or experience who is on his branch of the meme family tree").
// Every belief a villager takes in is kept with whom it came from and how: the unvoiced exchange (sim.step), a line said aloud in
// talk, what they saw or were part of. A record only: it moves no belief and decides nothing. From it, as each villager knows it:
//  - who seems to hold as they do, and who otherwise (seemWith, seemAgainst): from what each told them, so it can be wrong (they
//    may have changed their mind since; a quiet one is never counted) and it fades unless renewed; a plot shared is a deed, kept
//    while the plot lasts. Told to the villager as a fact ("These people seem to believe…"), never as something to do about it.
//  - the story behind a belief, in prose (storyOf): whom they had it from, and when, and who told them otherwise
//  - the count of each channel (heardCounts), for the math-layer audit
import { MEME, branchOf } from './memes.js';

export const HEARD = {
  on: true,
  keep: 8,      // tellings kept per villager per question, the newest (PLACEHOLDER)
  days: 3,      // a telling counts toward who seems to hold what for this long (PLACEHOLDER)
};
const lensOf = sim => (sim.models.find(m => m.def.id === sim.lens) || sim.models[0]).inst;
const topicOf = (sim, id) => sim.baseClaims.get(id)?.topic;
const rootOf = (sim, id) => sim.baseClaims.get(id)?.root ?? id;
const side = (sim, id) => { try { return branchOf(sim.cat, rootOf(sim, id)); } catch { return rootOf(sim, id); } };
const SEEN = /saw|was there|burial|in on it|aimed at them/;

// a telling taken in: listener `to`, the claim, how (the whisper's note, or 'math'), and from whom (an id, 'player', or null)
export function noteTold(sim, to, claim, how, from = null) {
  if (!HEARD.on || typeof to !== 'number' || claim == null) return;
  const topic = topicOf(sim, claim); if (!topic) return;
  const c = (sim.heardCount ||= { math: 0, voiced: 0, seen: 0, other: 0 });
  c[how === 'math' ? 'math' : SEEN.test(how) ? 'seen' : from != null ? 'voiced' : 'other']++;
  const T = ((sim.heardFrom ||= {})[to] ||= {}), list = (T[topic] ||= []);
  list.push({ claim, from, how, t: sim.t });
  if (list.length > HEARD.keep) list.splice(0, list.length - HEARD.keep);
}
export const heardOf = (sim, id, topic) => sim.heardFrom?.[id]?.[topic] || [];
export const heardCounts = sim => sim.heardCount || { math: 0, voiced: 0, seen: 0, other: 0 };

// who seems to hold as this villager does on a belief's side (its branch: across questions), and who otherwise on its question
function seen(sim, id, claim, want) {
  const mine = side(sim, claim), topic = topicOf(sim, claim), out = new Map(), last = new Map();
  // each one's latest word to them: on this question if they've given one, else on another question of this side
  for (const [q, list] of Object.entries(sim.heardFrom?.[id] || {})) for (const h of list) {
    if (typeof h.from !== 'number' || h.from === id || sim.agents[h.from]?.gone || sim.t - h.t > HEARD.days * 1440) continue;
    const here = q === topic, same = side(sim, h.claim) === mine;
    if (!here && !same) continue;
    const x = last.get(h.from);
    if (!x || (here && !x.here) || (here === x.here && h.t > x.t)) last.set(h.from, { ...h, here, same });
  }
  for (const [f, h] of last) if (want ? h.same : !h.same) out.set(f, { id: f, how: h.how === 'math' ? 'said so to you' : 'said so in talk', t: h.t });
  // a deed shared: in a live plot born of this side together (kept while it lasts); a stand against it, the other way
  for (const p of sim.plots || []) {
    if (p.status === 'over' || !p.members?.[id] || p.from == null || side(sim, p.from) !== mine) continue;
    if (want) for (const k of Object.keys(p.members)) if (+k !== id) out.set(+k, { id: +k, how: 'in a plot with you', t: p.members[k].t });
    if (!want) for (const q of sim.plots) if (q.status !== 'over' && (q.vs === p.id || p.vs === q.id)) for (const k of Object.keys(q.members)) out.set(+k, { id: +k, how: 'stands against your plot', t: q.members[k].t });
  }
  return [...out.values()];
}
export const seemWith = (sim, id, claim) => seen(sim, id, claim, true);
export const seemAgainst = (sim, id, claim) => seen(sim, id, claim, false);

// "These people seem to believe X: A, B." as a fact, nothing asked of them (Uri, 26 Oct)
export function seemText(sim, id, claim, label) {
  const n = xs => xs.map(x => sim.agents[x.id].name.split(' ')[0]).join(', ');
  const w = seemWith(sim, id, claim), o = seemAgainst(sim, id, claim);
  return [w.length ? `These people seem to believe ${label}: ${n(w)}.` : '', o.length ? `These seem to hold otherwise: ${n(o)}.` : ''].filter(Boolean).join(' ');
}

const ago = (sim, t) => { const d = Math.floor(sim.t / 1440) - Math.floor(t / 1440); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
const who = (sim, f) => f === 'player' ? 'the stranger in the blue cloak' : sim.agents[f]?.name.split(' ')[0] || 'someone';
// the story behind a belief, in prose: how they came to it, from whom, and who told them otherwise
export function storyOf(sim, id, claim) {
  const topic = topicOf(sim, claim), mine = side(sim, claim), list = heardOf(sim, id, topic);
  if (!list.length) return '';
  const same = list.filter(h => side(sim, h.claim) === mine), other = list.filter(h => side(sim, h.claim) !== mine);
  const said = same.filter(h => h.from != null), saw = same.filter(h => h.from == null && SEEN.test(h.how)), own = same.find(h => /born|reinvented/.test(h.how));
  const parts = [];
  if (saw.length) parts.push(`You saw it yourself ${ago(sim, saw[0].t)}`);
  if (own) parts.push(`It came to you ${ago(sim, own.t)}, a thought of your own`);
  if (said.length) {
    const first = said[0], rest = [...new Set(said.slice(1).map(h => h.from).filter(f => f !== first.from))];
    parts.push(`${parts.length ? 'and ' : 'You '}${parts.length ? 'you ' : ''}had it from ${who(sim, first.from)} ${ago(sim, first.t)}` +
      (rest.length ? `; ${rest.map(f => who(sim, f)).join(' and ')} told you the same since` : ''));
  }
  const against = [...new Set(other.filter(h => h.from != null).map(h => h.from))];
  return (parts.join(', ') + (parts.length ? '.' : '') + (against.length ? ` ${against.map(f => who(sim, f)).join(' and ')} told you otherwise.` : '')).trim();
}
