// The lord (the user, 19 Oct: "make the lord and make him have extra heft and compute, but not as much as the player").
// Until now Lord Garen (Wulfhere) was only a name in the lore; here he is a villager of the manor, with a mind like anyone's,
// and more weight: what he says in talk lands harder, his talks are voiced more, he remembers more, his planner thinks it
// through, and he alone can proclaim a decree (a deed, offered to his planner like any other: he decrees only if he has a
// goal and judges a decree the step). LORD.heft is under the player's narrative weight (MIND.pcWeight, 1). PLACEHOLDERS
import { DEEDS, MIND, deedDone, react } from './minds.js';
import { oe } from './village.js';

export const LORD = {
  on: true,
  heft: 0.6,   // 0..1: his voiced talks are voiced (1 + (boost - 1) × heft) as often, what he's heard say lands (1 + heft) as hard,
               // and he remembers as a leader of this standing does
  age: 48,
  public: 'the lord of Ashwick, who holds the hall on the hill; his steward collects the food-rent the village owes him',
  private: 'The harvest is poor and the food-rent owed to your hall will come in short. You mean to have it from the village whatever ' +
    'they say, and you are not sure anyone in Ashwick tells you the truth.',
};
export const isLord = a => a?.role === 'lord';
export const heftOf = (sim, id) => isLord(sim.agents[id]) ? LORD.heft : 0;

// at the start, in a setting with lore and a manor: the lord at home there
export function createLord(sim) {
  const manor = sim.map.buildings.find(b => b.kind === 'manor');
  if (!LORD.on || !manor || !sim.scenario.lore) return null;
  const x = manor.door % sim.map.W, y = (manor.door / sim.map.W) | 0;
  const a = sim.addAgent({ name: oe('Garen'), family: 'Hall', role: 'lord', home: manor, workTile: manor.door, sex: 'm', age: LORD.age,
    x, y, inside: manor, enter: manor, shirt: '#5a2a6a', hair: '#6b5a4a', skin: '#e0b896', lore: { public: LORD.public, private: LORD.private } });
  sim.lordId = a.id;
  DEEDS.decree = DECREE;
  return a;
}

// a decree: proclaimed through the steward, heard by every grown villager at once; what they make of it is theirs (the
// plan's question reaches them as news, and their loyalty leans them for or against it: minds.js react)
// (registered when the lord is made, not when this file loads: minds.js imports lord.js, so loading minds.js first reached
// this line before DEEDS existed, an import cycle)
const DECREE = {
  text: 'proclaim to all Ashwick, through your steward, that {about}',
  target: 'none',
  who: (sim, id) => isLord(sim.agents[id]),
  begin(sim, id, st) {
    const a = sim.agents[id], all = sim.agents.filter(o => !o.gone && o.role !== 'child' && o.id !== id).map(o => o.id);
    const what = (st.about || st.text).replace(/^that\s+/i, '').replace(/\.$/, '');
    const e = deedDone(sim, id, { text: `${a.name} proclaimed through his steward that ${what}`, did: [id], saw: all, level: 'goal', result: 'proclaimed',
      question: `What has ${a.name.split(' ')[0]} proclaimed?` });
    // (all heard it at once, so no one learns of it later as news: each hears the plan behind it now)
    if (e.goal) for (const k of all) react(sim, k, e.goal, 'heard it proclaimed');
  },
};
