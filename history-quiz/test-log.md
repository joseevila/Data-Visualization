# End-to-end test log (live app, headless Chrome)

Run with: `node tests/e2e.mjs`. First run: 69/81. After fixes: 81/81.
Triggers: empty = Geography category, search "zzzz", id "atlantis". Loading = the browser held the data request. Error = that request was then failed. Retry = request allowed again and "Try again" pressed. Also `?simulate=error` on the overview.

## First run (before fixes)
```
PASS | journey | a: overview headline | 61.9%
PASS | journey | a: view keeps filters | ?era=Modern+%281800%2B%29&difficulty=3
PASS | journey | a: detail count | 41 records
PASS | journey | a: record panel opens | The launch of Sputnik 1
PASS | journey | a: back returns to view with filters | /diagnostic-a?era=Modern+%281800%2B%29&difficulty=3&focus=Modern+%281800%2B%29
PASS | journey | a: focus restored on return | BUTTON Modern41 events
          
   
PASS | journey | a: reset clears filters | Showing: all periods · all levels· Category: History
PASS | journey | a: overview after reset shows all | (no filters)
PASS | journey | b: overview headline | 61.9%
PASS | journey | b: view keeps filters | ?era=Modern+%281800%2B%29&difficulty=3
PASS | journey | b: detail count | 128,157 records
PASS | journey | b: record panel opens | Which century saw the wave of European revolutions known as the Springtime of Nations?
PASS | journey | b: back returns to view with filters | /diagnostic-b?era=Modern+%281800%2B%29&difficulty=3&focus=3
PASS | journey | b: focus restored on return | BUTTON Hardof 533,078 mentions
      
PASS | journey | b: reset clears filters | Showing: all periods · all levels· Category: History
PASS | journey | b: overview after reset shows all | (no filters)
PASS | journey | c: overview headline | 61.9%
PASS | journey | c: view keeps filters | ?era=Modern+%281800%2B%29&difficulty=3
PASS | journey | c: detail count | 107,232 records
PASS | journey | c: record panel opens | Which of these happened first?
PASS | journey | c: back returns to view with filters | /diagnostic-c?era=Modern+%281800%2B%29&difficulty=3&focus=3
FAIL | journey | c: focus restored on return | BODY ← Overview · Level 2 diagnosti
PASS | journey | c: reset clears filters | Showing: all periods · all levels· Category: History
PASS | journey | c: overview after reset shows all | (no filters)
FAIL | journey | view B event table drills into the explorer | /event?era=Modern+%281800%2B%29&difficulty=3&id=sputnik&from=b
PASS | empty | overview: geography | message
PASS | empty | diagnostic-a: geography | empty state
PASS | empty | diagnostic-b: geography | empty state
PASS | empty | diagnostic-c: geography | empty state
PASS | empty | detail: geography | empty state
PASS | empty | explorer: search with no match | message
PASS | empty | explorer: clear restores records | 41 records
PASS | empty | explorer: unknown id | message
PASS | state | overview: loading shown while overview-data.json is held | GUMBEL QUIZ · LEVEL 1 OVERVIEW · PLAY THE QUIZ · DATA QUALITY Question bank overview Snaps
PASS | state | overview: error when request fails | GUMBEL QUIZ · LEVEL 1 OVERVIEW · PLAY THE QUIZ · DATA QUALITY Question bank overview Snapshot, not live Synthe
PASS | state | overview: no figures during error | no numbers
PASS | state | overview: retry recovers | figures back
PASS | state | view A: loading shown while diagnostic-data.json is held | Loading… Reading the GOLD snapshot.
PASS | state | view A: error when request fails | The data could not be loaded Failed to fetch. No figures are shown rather than zeros that could look real. Try
PASS | state | view A: no figures during error | no numbers
PASS | state | view A: retry recovers | figures back
PASS | state | explorer records: loading shown while chrono-3.bin is held | Loading question records… Up to 1.6 MB, read once.
PASS | state | explorer records: error when request fails | The records could not be loaded Failed to fetch. No rows or totals are shown. Try again ← Back to Diagnostic B
PASS | state | explorer records: no figures during error | no numbers
PASS | state | explorer records: retry recovers | figures back
PASS | state | overview ?simulate=error | GUMBEL QUIZ · LEVEL 1 OVERVIEW · PLAY THE QUIZ · DATA QUALITY Question bank overview Snaps
PASS | metric | /overview agrees | 329,992 of 533,078
PASS | metric | /diagnostic-a agrees | 329,992 of 533,078
PASS | metric | /diagnostic-b agrees | 61.9%
PASS | metric | /diagnostic-c agrees | 61.9%
PASS | metric | /detail agrees | 329,992
PASS | labels | overview: every control has a name | 0 unnamed
FAIL | keyboard | overview: 25 Tabs show visible focus | 25 stops, 9 without outline
PASS | narrow | overview: no page-wide sideways scroll at 375px | 0px overflow
FAIL | narrow | overview: wide tables scroll by keyboard and are labelled | 1 wide, 1 not focusable/labelled
PASS | labels | view-a: every control has a name | 0 unnamed
PASS | keyboard | view-a: 25 Tabs show visible focus | 25 stops, 0 without outline
PASS | narrow | view-a: no page-wide sideways scroll at 375px | 0px overflow
FAIL | narrow | view-a: wide tables scroll by keyboard and are labelled | 1 wide, 1 not focusable/labelled
PASS | labels | view-b: every control has a name | 0 unnamed
PASS | keyboard | view-b: 25 Tabs show visible focus | 25 stops, 0 without outline
PASS | narrow | view-b: no page-wide sideways scroll at 375px | 0px overflow
FAIL | narrow | view-b: wide tables scroll by keyboard and are labelled | 3 wide, 3 not focusable/labelled
PASS | labels | view-c: every control has a name | 0 unnamed
PASS | keyboard | view-c: 25 Tabs show visible focus | 25 stops, 0 without outline
PASS | narrow | view-c: no page-wide sideways scroll at 375px | 0px overflow
FAIL | narrow | view-c: wide tables scroll by keyboard and are labelled | 1 wide, 1 not focusable/labelled
PASS | labels | detail-a: every control has a name | 0 unnamed
PASS | keyboard | detail-a: 25 Tabs show visible focus | 25 stops, 0 without outline
PASS | narrow | detail-a: no page-wide sideways scroll at 375px | 0px overflow
FAIL | narrow | detail-a: wide tables scroll by keyboard and are labelled | 1 wide, 1 not focusable/labelled
PASS | labels | detail-b: every control has a name | 0 unnamed
PASS | keyboard | detail-b: 25 Tabs show visible focus | 25 stops, 0 without outline
PASS | narrow | detail-b: no page-wide sideways scroll at 375px | 0px overflow
FAIL | narrow | detail-b: wide tables scroll by keyboard and are labelled | 3 wide, 3 not focusable/labelled
PASS | keyboard | explorer: Enter opens record, focus moves to it | The launch of Sputnik 1
PASS | keyboard | explorer: Esc closes, focus back on row | A
FAIL | keyboard | explorer: focus kept after changing page | BODY 

      ← Overview ·
FAIL | keyboard | overview: focus kept after removing a filter chip | BODY 
FAIL | keyboard | view A: focus kept after removing a filter chip | BODY 
PASS | console | no uncaught JavaScript errors | none
69/81 passed
```

## Final run (after fixes)
```
PASS | journey | a: overview headline | 61.9%
PASS | journey | a: view keeps filters | ?era=Modern+%281800%2B%29&difficulty=3
PASS | journey | a: detail count | 41 records
PASS | journey | a: record panel opens | The launch of Sputnik 1
PASS | journey | a: back returns to view with filters | /diagnostic-a?era=Modern+%281800%2B%29&difficulty=3&focus=Modern+%281800%2B%29
PASS | journey | a: focus restored on return | BUTTON Modern41 events
          
   
PASS | journey | a: reset clears filters | Showing: all periods · all levels· Category: History
PASS | journey | a: overview after reset shows all | (no filters)
PASS | journey | b: overview headline | 61.9%
PASS | journey | b: view keeps filters | ?era=Modern+%281800%2B%29&difficulty=3
PASS | journey | b: detail count | 128,157 records
PASS | journey | b: record panel opens | Which century saw the wave of European revolutions known as the Springtime of Nations?
PASS | journey | b: back returns to view with filters | /diagnostic-b?era=Modern+%281800%2B%29&difficulty=3&focus=3
PASS | journey | b: focus restored on return | BUTTON Hardof 533,078 mentions
      
PASS | journey | b: reset clears filters | Showing: all periods · all levels· Category: History
PASS | journey | b: overview after reset shows all | (no filters)
PASS | journey | c: overview headline | 61.9%
PASS | journey | c: view keeps filters | ?era=Modern+%281800%2B%29&difficulty=3
PASS | journey | c: detail count | 107,232 records
PASS | journey | c: record panel opens | Which of these happened first?
PASS | journey | c: back returns to view with filters | /diagnostic-c?era=Modern+%281800%2B%29&difficulty=3&focus=3
PASS | journey | c: focus restored on return | BUTTON Hardof 133,264 questions
     
PASS | journey | c: reset clears filters | Showing: all periods · all levels· Category: History
PASS | journey | c: overview after reset shows all | (no filters)
PASS | journey | view B event table drills into the explorer | /detail?era=Modern+%281800%2B%29&difficulty=3&view=a&from=b&id=sputnik
PASS | empty | overview: geography | message
PASS | empty | diagnostic-a: geography | empty state
PASS | empty | diagnostic-b: geography | empty state
PASS | empty | diagnostic-c: geography | empty state
PASS | empty | detail: geography | empty state
PASS | empty | explorer: search with no match | message
PASS | empty | explorer: clear restores records | 41 records
PASS | empty | explorer: unknown id | message
PASS | state | overview: loading shown while overview-data.json is held | GUMBEL QUIZ · LEVEL 1 OVERVIEW · PLAY THE QUIZ · DATA QUALITY Question bank overview Snaps
PASS | state | overview: error when request fails | GUMBEL QUIZ · LEVEL 1 OVERVIEW · PLAY THE QUIZ · DATA QUALITY Question bank overview Snapshot, not live Synthe
PASS | state | overview: no figures during error | no numbers
PASS | state | overview: retry recovers | figures back
PASS | state | view A: loading shown while diagnostic-data.json is held | Loading… Reading the GOLD snapshot.
PASS | state | view A: error when request fails | The data could not be loaded Failed to fetch. No figures are shown rather than zeros that could look real. Try
PASS | state | view A: no figures during error | no numbers
PASS | state | view A: retry recovers | figures back
PASS | state | explorer records: loading shown while chrono-3.bin is held | Loading question records… Up to 1.6 MB, read once.
PASS | state | explorer records: error when request fails | The records could not be loaded Failed to fetch. No rows or totals are shown. Try again ← Back to Diagnostic B
PASS | state | explorer records: no figures during error | no numbers
PASS | state | explorer records: retry recovers | figures back
PASS | state | overview ?simulate=error | GUMBEL QUIZ · LEVEL 1 OVERVIEW · PLAY THE QUIZ · DATA QUALITY Question bank overview Snaps
PASS | metric | /overview agrees | 329,992 of 533,078
PASS | metric | /diagnostic-a agrees | 329,992 of 533,078
PASS | metric | /diagnostic-b agrees | 61.9%
PASS | metric | /diagnostic-c agrees | 61.9%
PASS | metric | /detail agrees | 329,992
PASS | labels | overview: every control has a name | 0 unnamed
PASS | keyboard | overview: 25 Tabs show visible focus | 25 stops, 0 without outline
PASS | narrow | overview: no page-wide sideways scroll at 375px | 0px overflow
PASS | narrow | overview: wide tables scroll by keyboard and are labelled | 1 wide, 0 not focusable/labelled
PASS | labels | view-a: every control has a name | 0 unnamed
PASS | keyboard | view-a: 25 Tabs show visible focus | 25 stops, 0 without outline
PASS | narrow | view-a: no page-wide sideways scroll at 375px | 0px overflow
PASS | narrow | view-a: wide tables scroll by keyboard and are labelled | 1 wide, 0 not focusable/labelled
PASS | labels | view-b: every control has a name | 0 unnamed
PASS | keyboard | view-b: 25 Tabs show visible focus | 25 stops, 0 without outline
PASS | narrow | view-b: no page-wide sideways scroll at 375px | 0px overflow
PASS | narrow | view-b: wide tables scroll by keyboard and are labelled | 3 wide, 0 not focusable/labelled
PASS | labels | view-c: every control has a name | 0 unnamed
PASS | keyboard | view-c: 25 Tabs show visible focus | 25 stops, 0 without outline
PASS | narrow | view-c: no page-wide sideways scroll at 375px | 0px overflow
PASS | narrow | view-c: wide tables scroll by keyboard and are labelled | 1 wide, 0 not focusable/labelled
PASS | labels | detail-a: every control has a name | 0 unnamed
PASS | keyboard | detail-a: 25 Tabs show visible focus | 25 stops, 0 without outline
PASS | narrow | detail-a: no page-wide sideways scroll at 375px | 0px overflow
PASS | narrow | detail-a: wide tables scroll by keyboard and are labelled | 1 wide, 0 not focusable/labelled
PASS | labels | detail-b: every control has a name | 0 unnamed
PASS | keyboard | detail-b: 25 Tabs show visible focus | 25 stops, 0 without outline
PASS | narrow | detail-b: no page-wide sideways scroll at 375px | 0px overflow
PASS | narrow | detail-b: wide tables scroll by keyboard and are labelled | 3 wide, 0 not focusable/labelled
PASS | keyboard | explorer: Enter opens record, focus moves to it | The launch of Sputnik 1
PASS | keyboard | explorer: Esc closes, focus back on row | A
PASS | keyboard | explorer: focus kept after changing page | BUTTON « First
PASS | keyboard | overview: focus kept after removing a filter chip | SELECT f-era
PASS | keyboard | view A: focus kept after removing a filter chip | SELECT f-era
PASS | console | no uncaught JavaScript errors | none
81/81 passed
```
