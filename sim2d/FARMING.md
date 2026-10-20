# Food, farming and the food-rent: design (draft, 20 Oct)

Uri: "an actual farming and taxation system with current food stores in the setting." Today grain, the harvest and
the feorm exist only as words (setting text, lore: "you cannot pay the food-rent"). Nothing is short in fact, so grain
talk has no stakes: the marks put "grain is running low" with the dull ones. With real stores, the numbers make the
stakes, and the model only voices them (the thesis: sim math plus surgical model use, no scripted story).

## v1: stores, eating, the food-rent (no growing season yet; the setting is late autumn, the harvest is in)

What is tracked (src/food.js, new)
- Each household: grain in store (bushels), seed kept back for spring, mouths (from village.js), the feorm it owes
  (by its holding: more land, more owed) and what it has paid.
- The lord's hall: its store, and the feorm due in.
- Debts: who owes whom how much grain (a loan, an unpaid feorm, a theft found out). The ledger records how each came about.
- Fields: each household holds strips of a size (acres), each with a blight share (the low fields worst, by the setting).
  Grain in store at the start = field size × yield × (1 − blight) (Uri, 20 Oct), less what the lore says went
  elsewhere (the stream farm sold its seed grain to the eastern traders).
- Hunger, each villager (0..1): rises on a day without enough to eat, falls when fed; the young, the old and the sick
  worse. Past a point it weakens them (shorter tempers, less work), and if it lasts, they die (Uri: individual death).
- The village's starvation meter: the share of mouths going hungry, put in the setting lore every prompt sees ("Half
  of Ashwick goes hungry now"), so the whole village talks against a real backdrop.

What changes it, each day
- Eating: each mouth eats a share; a household that runs dry goes hungry (a mood, and a plain fact in their prompt).
- Martinmas (day ~14, the setting's "two weeks away"): the feorm falls due. The steward collects from what each house
  has. Short houses owe the rest as debt. What the lord does about it is the lord's model's choice (his goal, lord.js),
  never the code's.
- Deeds (the world module's way: chosen by the planner, carried out by the world):
  give or lend grain (to kin, to the hungry, to win someone over), steal grain (from any store: witnesses, a secret,
  maybe found out; FLAG: how likely, how often seen, to be tuned), hide grain (from the steward), pay what you owe, sell
  seed grain (now food, then no spring crop).
- The world already has: wild hogs (they could root into a store), raids, sickness (fewer hands, more need).

Who knows what
- Each villager knows their own household's store and debts exactly; the reeve keeps the tally of who owes what; the
  steward knows what came in. Everyone else learns only by talk, by seeing (a full cart, an empty larder), or a deed's
  news (the ledger, as now).
- A claim about stores can be checked against the truth, in code, like the evidence check: "Beorn can't pay the
  feorm" is true or false, so people can be right, wrong or lying, and the lie can come out.

What villagers see (one line in their prompt, plain): "Your house has about 3 weeks of grain; you owe the lord 4
bushels at Martinmas and have 2." The rest is theirs.

## Later
- v2, for the long runs (note 12): seasons. Plough, sow (with the seed you kept), the weather and blight by chance, the
  harvest; the feorm each year. A hungry spring after a bad autumn is a story the math makes on its own.
- v3: a market (prices that move with scarcity), the miller's toll on grinding, traders buying and selling.
- FLAG v2/v3 (Uri): selling and buying fields (a hungry house sells its strip for grain; a rich one gathers land).
- The player: an inventory for light things (coin, a knife, bread, a token), not a store or fields.

## Who decides what
- Uri (meaning): the numbers (a mouth's share, the starting stores, the feorm rate, what a holding yields), whether
  stealing grain is possible and how likely to be seen, whether the reeve's tally is public, the prompt line's wording,
  when v2/v3 come.
- Claude (mechanism): food.js, the deeds, the prompt fact, the claim check, the headless summary line ("stores: 3
  houses short, 1 hungry, feorm 60% paid"), tests.

## Risks
- Numbers set wrong: everyone starves by day 5, or no one is ever short. A dry-run without the model (stores and eating
  only, days in a second) will tune them before any long run.
- The model saying numbers it shouldn't know: the prompt gives each villager only their own house's numbers.
- Too much story from grain: the director weighs stories by charge; grain is one source among the rest.

## Settled (Uri, 20 Oct)
- Stores from field size × blight. Stealing from any store, flagged to tune. Hunger per villager, leading to death; a
  village starvation meter in the setting lore. Fields bought and sold: v2/v3. The player: a light inventory.

## Dry-run numbers (tests/food/dryrun.mjs, no model, the seed-13 village's 8 households, 20 Oct)
- A first guess (10 bu an acre, all of it food) gave most houses 1-5 years of grain: no stakes. All of a hard year's
  grain as food at 6 bu an acre, a third to ale, beasts and sales, killed every house by spring: too harsh.
- The middle: about 8 bu an acre net of seed, 20-30% to other uses, a feorm of 1-1.5 bu an acre, an adult eating 0.02 bu
  a day (about 1.2 lb of grain), a child 0.012; hunger rising 0.012 a day unfed (children ×1.5), so about 85 days with
  nothing kills. Then, with no one helping anyone: 3 of 8 houses short at Martinmas, the blighted house's first death
  near day 60, half the houses with a death by spring. A hungry winter; sharing, lending, theft and the lord's mercy
  decide who lives. A 3-day run sees no deaths: its stakes are the foresight ("three weeks of grain left").

## Still open
1. The feorm: by field size (assumed, since stores are), or flat per household?
2. The numbers (a mouth's daily share, yield an acre, the hunger rate and the point of death): Claude proposes them
   from a dry-run (no model) so a hungry winter bites by Martinmas without killing the village in a week; Uri sets them.
