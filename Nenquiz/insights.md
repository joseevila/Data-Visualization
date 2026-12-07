# Three insights (synthetic scenario: the generated question bank)

Audience: the owner of the quiz question bank. Decision: what to change in the generator before the next bank build.
Snapshot 4 Dec 2026. These describe the generated bank, not real history or real players. There is no earlier snapshot, so nothing here is a change over time.

## 1. Overall: the bank leans modern
- Metric: share of history mentions about events from 1800 on. All periods, all levels, History.
- Value: 56.8% (907,880 of 1,599,242 mentions), vs 43.2% for all earlier periods together. Modern events are 41 of 82 (50.0%), so each is used 1.14x the average.
- Evidence: https://nenquiz-history.vercel.app/overview → "Why? Diagnose this" (view A). Screenshot i1-overall.png
- Challenge: "the generator favours modern events" is too strong. Most of the 56.8% comes from 50.0% of events being modern; only 6.8 points come from extra reuse.
- Limitation: "Modern" is one period definition (1800+) covering half the events.
- Possible explanation (not shown): the fact list was written with more recent events.
- Proposed action: set a target mix by period for the fact list.

## 2. Diagnostic difference: hard questions are more modern because of close dates
- Metric: Modern share of mentions by level, History.
- Value: easy 50.8% (of 533,079) → hard 61.9% (of 533,078): +11.1 points. A gap under 50 years decides 82.5% of hard chronology questions (109,955 of 133,264) and 0% of easy ones.
- Inside the same gap band (50-199 years) the direction reverses: easy 60.4% (of 84,480) → hard 43.6% (of 93,236).
- Evidence: https://nenquiz-history.vercel.app/diagnostic-c?era=Modern+%281800%2B%29&difficulty=3 Screenshot i2-dategaps.png
- Challenge: do a few clusters (world wars, Cold War) cause it? Removing the 24 most crowded modern events: easy 29.2% → hard 36.5% (+7.3 points). The lean stays; the sample keeps only 75,028 of 399,792 questions.
- Limitation: the date gap is part of the difficulty rule, so this explains the generator, not how hard people find questions.
- Proposed action: balance periods within each level, or limit close-date pairs from the same period.

## 3. Detail records: the wording of chronology questions changes with level
- Metric: share of chronology questions asking "Which of these happened most recently?" All periods, History.
- Value: easy 18.0% (24,020 of 133,264), medium 56.0% (74,686), hard 73.0% (97,281): +55.0 points easy to hard.
- Evidence: https://nenquiz-history.vercel.app/detail?view=b&difficulty=3&q=chrono%3Alast and ...difficulty=1&q=chrono%3Alast  Screenshots i3-records-hard.png, i3-records-easy.png
- Check: counted again with SQL on the question text; same three counts. The generator asks for "most recently" on 35% of draws, so the level mix is produced by filtering, not by that setting.
- Rejected claim: "96.2% of hard questions name a modern event". Easy is 96.0%, so it does not separate the levels.
- Rejected claim: "players can guess modern on hard questions" (the correct answer is modern in 79.5% of hard vs 19.0% of easy chronology questions). This follows largely from the wording, and no player answers were collected.
- Possible explanation (not tested): the latest two events are often both modern and close together, so "most recently" scores as hard more often.
- Limitation: wording alone is not shown to make a question harder.
- Proposed action: fix the share of each wording per level (for example 50/50).

## Missing evidence
Real player answers (correct rate, time to answer) per level, gap band and wording.
