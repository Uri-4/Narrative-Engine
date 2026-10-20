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
- Starting stores from the setting and lore, with a household's lore fixing its own: the blighted low fields start
  short ("your wheat is ruined" becomes a number), the stream farm sold its seed grain, the miller has plenty.

What changes it, each day
- Eating: each mouth eats a share; a household that runs dry goes hungry (a mood, and a plain fact in their prompt).
- Martinmas (day ~14, the setting's "two weeks away"): the feorm falls due. The steward collects from what each house
  has. Short houses owe the rest as debt. What the lord does about it is the lord's model's choice (his goal, lord.js),
  never the code's.
- Deeds (the world module's way: chosen by the planner, carried out by the world):
  give or lend grain (to kin, to the hungry, to win someone over), steal grain (from a store: witnesses, a secret,
  maybe found out), hide grain (from the steward), pay what you owe, sell seed grain (now food, then no spring crop).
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

## Open questions for Uri
1. Feorm by holding (land) or by household (flat)?
2. Can anyone steal grain from a store in v1, or only from the hall?
3. Hunger: a mood only, or also sickness and death if it goes on?
4. Should the player have a store too, as a traveller begging and working for bread?
