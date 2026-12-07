# Decision memo: what to change in the question bank
For: question-bank owner. Based on the 4 Dec 2026 snapshot of generated data. Written 5 Dec 2026.
Priority, value, effort and confidence are judgements, not measurements. No impact has been measured yet.

| Priority | Observation (fact) | Hypothesis (not tested) | Recommendation | Expected value | Effort | Confidence |
|---|---|---|---|---|---|---|
| 1 | "Most recently" wording: 18.0% of easy, 56.0% of medium, 73.0% of hard chronology questions | Filtering by difficulty creates the skew; evening it out also changes which periods reach hard | Test build with about 50/50 wording at each level | Medium: levels differ less by wording | Low: one rule in the build script | High in the fact, medium that the fix works |
| 2 | Modern share: 50.8% easy, 61.9% hard (+11.1 points); 82.5% of hard chronology questions decided by a gap under 50 years | Close modern dates push modern events into hard | Limit close same-period pairs, or set a period range per level | High: targets the biggest level difference | Medium: new rule, may reduce unique questions | Medium: direction reverses inside the 50-199 year band; effect shrinks to +7.3 without crowded events |
| 3 | Modern: 56.8% of 1,599,242 history mentions; 41 of 82 events | The event list leans recent | Agree a target period mix, then add sourced older events | Uncertain: depends on what mix the owner wants | High: new events need sources | Low that it is a problem at all |

## First step
- Action: in a copy of the build, set a wording quota per level for chronology questions. The live app and current bank stay unchanged.
- Owner role: question-bank owner.
- Timing (proposed): test build and review by 12 Dec 2026.
- Success measure: "most recently" share between 45% and 55% at every level (today 18.0 / 56.0 / 73.0%).
- Guardrails: 133,264 chronology questions per level; no duplicate questions; 0 wrong answers in the record check; every deciding gap at least 5 years; Modern share on hard not above 61.9%.
- Validation: build the copy, recount by level and wording with SQL, rerun the record check, compare Modern share by level before and after.
- Decision: adopt only if the success measure and all guardrails pass.

## What would change the recommendation
- 50/50 cannot be reached without losing questions or adding repeats (not yet known; easy has only 24,020 "most recently" questions today): relax the target.
- Modern share on hard goes up: do priority 2 first.
- Real answers show no difference in correct rate or time between the two wordings: lower priority 1.
- Real answers show hard questions are not harder than easy ones: revisit the difficulty rule before balancing anything.

## Next investigation
Record real answers (correct or not, time) by level, wording and gap band. None exist today.

## Test result (run 5 Dec 2026, copy of the build only; one seed)
Change: tests/wording-test/build-db.patch. Counts: tests/wording-test/result.txt.

| Check | Before | After | Result |
|---|---|---|---|
| "Most recently" share, easy / medium / hard | 18.0 / 56.0 / 73.0% | 50.0 / 50.0 / 50.0% | Pass |
| Chronology questions per level | 133,264 | 133,264 | Pass |
| Duplicate questions (history) | 0 | 0 | Pass |
| Wrong answers / record check mismatches (399,866) | 0 | 0 | Pass |
| Smallest deciding gap | 5 years | 5 years | Pass |
| Modern share on hard (not above 61.9%) | 61.9% | 61.2% | Pass |
| Modern share on easy (not a guardrail) | 50.8% | 45.4% | Moved |
| Modern gap, hard minus easy (not a guardrail) | +11.1 points | +15.8 points | Worse |

Other: Modern share of all history mentions 56.8% -> 54.7%; hard chronology questions decided by a gap under 50 years 82.5% -> 79.4%.

Updated recommendation: the wording fix works, but do not adopt it on its own. It widens the Modern difference between easy and hard. The guardrail should have covered that difference. Next test: wording quota together with priority 2 (period balance per level), with the guardrail "hard minus easy not above 11.1 points". The live app and current bank are unchanged. Not checked: other random seeds, geography questions (the test build draws a different set), real players.
