# Small-sim journal

Uri, 14 Dec: "spawn small sims of 4 to 6 npcs using 4b model and essentially diy rl them with different tweaks until we get a
story and 1:1 event to meme", watched live, "and keep track and logs between sims to see what worked and why".

**How to read it**
- Every run: `runs/small/<name>.log` (the whole talk), `.json` (the whole run), one line in `runs/small/index.jsonl` (scores + flags).
- Leaderboard: `node tests/small/board.mjs`. Re-score a run: `node tests/small/score.mjs runs/small/<name>`.
- Watch live: `python3 livemap.py 8791`, then http://localhost:8791.
- Run one: `tests/small/run.sh <name> <minutes> <seed> [flags]` (6 villagers: 3 houses × 2 adults, qwen3.5:4b).

**The scores** (fixed before the first run)
- **event → meme**: of everything that happened (deeds, hogs, gatherings called), the share then talked of in the villagers'
  own words (a talk-born claim descending from the event's news). Goal: 100% (1:1). Full 26-person village: 33%.
- **stories**: threads that ran the whole chain: a claim said in talk → someone's goal → a deed for it → that deed talked of.
  Goal: at least one per run. Full village: 1 per run.
- A tweak "worked" only if it beats base on the same seed and holds on a second seed.

**Entries** (newest last: what changed, why, what happened, why I think so)

### Round 0: base-s5 (14 Dec 13:58), stopped
Started with the live picture off; stopped at 7 min so round 1 could start and be watched. No score.

### Round 1: 2 at once, seed 7, 15 min, 3 houses × 2 adults (13 people with children, the lord and the stranger)
| run | changed | day | events | talked of | stories |
|---|---|---|---|---|---|
| base-s7 | nothing | 1.51 | 24 | 42% | 2 |
| nov4-s7 | a fresh meme pulls 4× (`--meme=novelty:4`) | 1.27 | 25 | 24% | 3 |

- **The laptop holds 2 at once.** Each ran at about 1.3–1.5 village days in 15 min.
- **Novelty 4× did not help:** 24% vs 42% talked of. One seed, so not a verdict, but no reason to follow it.
- **The real bottleneck: too little talk.** Only 17 and 12 voiced talks in a run, against 20 deeds. Events outran talk:
  most were never talked of because there were hardly any talks for them to be talked of in. Cause: `BIRTH.chance` = 5%
  of meetings voiced, tuned for a 26-person village (~87 meetings a day). With 8 grown-ups, 5% is a handful.
- **Odd things seen:** Mildrith's claim "she intends to execute Osric and consume his body as food" (cannibalism out of a
  hunger story); "Osric took Wulfhere's word on judging disputes" recorded 4 times (the same deed logged again and again);
  Hild set against driving hogs off her own field (base-s5). To look into.
- **Next:** no children (`--kids=0`, new option: the village's children per house), and voice more meetings: 5% / 30% / 100%.

### Round 2 (headless, 3 at once) stopped; moved into the lab (14 Dec ~14:40)
Uri chose: test sims run in the lab itself (`?name=`), full view, saved every minute for the scorer. Round 2 in the lab ran 8 min
(day 0.2), too short to score; found the lab's talk 12 sim hours behind the map at "1 day per 16 min".

### Round 3 (lab, from ~15:05): base / 1 in 3 voiced / all voiced, seed 7, 8 adults, with bodies and talk in sync
- New: bodies (world.js: lie where they fell, rot in a day; eat / bury / hide), the map clock, quiet watch view.
- Sync: a pair picked to be voiced stand talking until their words are in (≤ 60 min); the clock waits while voiced talk is more
  than 20 sim min behind it. Checked live: Edric and Wulfhere held talking while their words were written; clock moving.

### Round 3 result (lab, seed 7): only r3-v100 ran; Chrome put the other two tabs to sleep at ~40 min
r3-v100 (all voiced): 3 days in 6 h, 89 talks, 158 claims, event → meme 19% (6/31), 0 stories, no deaths. Talk sharp (the
poisoned well, theft, hoarding) but deeds mild: 70 deeds, mostly gatherings called again and again (Aldred 8×, Wulfhere 4×,
most drew only the caller), "went to", "confronted". Goals: "investigate Hild's complaint", "listen further", "resolve quietly".
**Why (found):** the test windows read Uri's own saved lab settings (rule "The memory keeper", his village text, story switches,
dissonance on), so the lab village was not the headless one (which, same seed, had "kill Osric", a forged death warrant,
a drive-out). **Fixed:** a test window ignores saved settings and uses the headless defaults (rule evidence, dissonance 0).
**Gathering loop fixed:** the planner is now told its last two gatherings and who came ("no one came but you").

### Round 4 (lab, from ~21:55): same three arms, headless-equal settings
