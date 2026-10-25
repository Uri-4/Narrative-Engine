# Tighter merging (Uri, 25 Oct, approved: meme families, part a). Written before running.

Today a claim this close to a known meme (mxbai ≥ MEME.childAt 0.78) is asked of the 7B: same story, higher or lower stakes.
On the busy questions of H2-H4 most rivals are their own family: the same story told several ways ("The tallies are causing
trouble" / "Tallies cause a stir in Ashwick" / "The lord tallies are disputed") is born again and again below 0.78.

- **Change**: the judge gets a fourth answer, "a different story", so a lower bar can't wrongly join two stories; the bar (childAt)
  is tried at 0.78 (now), 0.70, 0.65, 0.60.
- **Pairs**: the 60 of pairs.json and 56 new from the busy questions (pairs-busy.json), labelled before running.
- **Score, fixed here**: family right (same/child vs other) minus 2 × wrongly joined (joining two stories is worse than missing a
  retelling: it would pool weight across stories). Highest score wins; ties to the higher bar (fewer model calls).
- Also reported: retellings merged as "same", children kept, model calls per new claim.
