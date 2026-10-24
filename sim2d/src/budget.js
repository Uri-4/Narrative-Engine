// The voicing budget (Uri, 24 Oct, approved through the planning session: a smooth clock that never waits for the model, and
// tests that measure the world a player will see). The model's time is the budget: BUDGET.perDay GPU seconds per game day,
// refilled game minute by game minute into a bucket that holds bucketHours of it, so a quiet night pays for a busy morning.
// Everything on the card spends from it what it really took (llm.js gpuBusySecs: talks, plans, dreams, the player's chats).
//
// Which talks are voiced: those that must be (a step meeting, unvoiced, never happens; the player's own talks and, in the lab,
// talks within sight of the player) always, charged all the same; the rest drawn every drawEvery game minutes by lottery,
// weighted by their odds (births.js voiceOdds: a goal, standing, a nudge, a secret in drink, the player's attention), while the
// bucket has room. A lottery, not the top few: the top few would starve ordinary talk, where talk-born memes come from. A talk
// not drawn goes silent: the meeting still happened (the belief models exchanged their views), it just wasn't voiced.
//
// All numbers PLACEHOLDER, Uri's to set (tests: tests/budget/).
import { gpuBusySecs } from './llm.js';

export const BUDGET = {
  perDay: 960,       // GPU seconds of model time a game day: a 16-minute game day in the lab (1.5 game minutes a second)
  bucketHours: 3,    // the bucket holds this many game hours of refill
  drawEvery: 5,      // game minutes between draws
  pick: 'lottery',   // 'lottery' (weighted, without replacement) | 'top' (strict highest odds first: the starvation test)
  estStart: 10,      // GPU seconds a voiced talk costs, before any is measured (the long runs: 9-11 with plans and dreams)
  sight: 10,         // the lab: a talk this many tiles from the player is within sight, and must be voiced
};

export function makeBudget(sim, o = {}) {
  const b = { ...BUDGET, ...o };
  b.cap = b.perDay / 1440 * 60 * b.bucketHours;
  Object.assign(b, { level: b.cap, t: sim.t, pool: [], busy0: gpuBusySecs(), spent: 0, voiced: 0, days: {} });
  return b;
}
const day = (b, t) => (b.days[Math.floor(t / 1440)] ||= { offered: 0, must: 0, drawn: 0, silent: 0, valve: 0, spent: 0, level: 0 });
// a voiced talk's cost so far: the GPU time spent over the talks voiced (plans and dreams ride on talk, so they're in it)
export const estimate = b => b.voiced >= 5 ? b.spent / b.voiced : b.estStart;
// the bucket brought up to the clock: refilled by the game minutes passed, charged the GPU time used since
export function settle(b, t) {
  b.level = Math.min(b.cap, b.level + b.perDay / 1440 * (t - b.t)); b.t = t;
  const now = gpuBusySecs(), used = now - b.busy0; b.busy0 = now;
  b.level -= used; b.spent += used; day(b, t).spent += used; day(b, t).level = b.level;
}
// an encounter that might be voiced, with its odds (voiceOdds) and the talk as it was then (the caller's capture)
export function offer(b, t, talk, odds) {
  if (!(odds.p > 0) && !odds.must) return;
  b.pool.push({ talk, w: odds.p, must: !!odds.must });
  const d = day(b, t); d.offered++; if (odds.must) d.must++;
}
// the draw: what must be, then the rest by lottery while the bucket has room. Returns the talks to voice, those that must first.
// valve: true when what must be voiced alone is more than the bucket holds (the lab slows its clock a little; never stops)
export function draw(b, t, rng) {
  settle(b, t);
  const est = estimate(b), d = day(b, t), must = b.pool.filter(c => c.must), rest = b.pool.filter(c => !c.must);
  b.pool = [];
  let room = b.level - est * must.length;
  const valve = must.length > 0 && room < 0; if (valve) d.valve++;   // (only what must be voiced counts: the bucket dips below 0 by itself, charged after the fact)
  const chosen = [];
  if (b.pick === 'top') rest.sort((x, y) => y.w - x.w);
  while (rest.length && room >= est) {
    let i = 0;
    if (b.pick !== 'top') { const tot = rest.reduce((s, c) => s + c.w, 0); let r = rng.next() * tot; while (i < rest.length - 1 && (r -= rest[i].w) > 0) i++; }
    chosen.push(rest.splice(i, 1)[0]); room -= est;
  }
  d.drawn += chosen.length; d.silent += rest.length;
  b.voiced += must.length + chosen.length;
  return { talks: [...must, ...chosen].map(c => c.talk), valve };
}
// due for a draw at game minute t
export const due = (b, t) => t - (b.lastDraw ?? -Infinity) >= b.drawEvery && (b.lastDraw = t, true);
// the per-day record, for the run file
export const report = b => ({ perDay: b.perDay, bucketHours: b.bucketHours, pick: b.pick, estimate: +estimate(b).toFixed(2), days: b.days });
