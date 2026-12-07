# Game design prompt: NenQuiz History

Paste this into any AI or hand it to a designer or developer.

---

You are designing **NenQuiz History**, a web game that measures how much history and geography a person really knows, and then keeps them learning.

## Core idea
The question is not "how many did you get right" but **"do you actually know this, or are you guessing?"** Every question has 4 options, so pure guessing scores about 25%. The game is built to tell knowledge apart from luck.

## Part 1: Placement test (first session)
- 15 questions in three rounds of 5: **Round 1 Easy → Round 2 Medium → Round 3 Hard**, always in that order.
- Topics are mixed: half history, half geography.
- After every answer, show right or wrong plus a one-line fact that teaches something.
- **Guess detection, per round:** 3 or more right out of 5 counts as *real knowledge* (luck alone gets there only about 10% of the time), 2 counts as *maybe guessing*, and 0–1 is *chance level*.
- **Level assigned:** Hard if Medium and Hard both show real knowledge; Medium if Easy and Medium do; otherwise Easy.
- **Knowledge score (0–100):** weighted points (easy 1, medium 2, hard 3), divided by 30.
- **Titles:** First-time tourist (0–20), Curious traveller (21–45), Well-read traveller (46–70), Local guide (71–100).
- If the player gets zero right, say so kindly ("even random guesses usually land 3 or 4") and start them on Easy.

## Part 2: Endless play
- Random questions at the player's level, filtered by topic: Mixed, History or Geography.
- **Adaptive:** 3 right in a row moves the player up a level, and 2 wrong in a row moves them down.
- Never repeat a question the player has already seen. Remember the last 3,000.
- Show live accuracy and streak. The player can retake the placement test at any time.

## Question bank: 1,000,000 questions
- Every question has: category, type, difficulty (1–3), question, 4 options, the index of the correct answer, a fact, and a random sort key for fast random picks.
- Rules carried over from NenQuiz and improved: facts must be verifiable and stable (no "currently" and no records that change), every distractor comes from the same category as the answer, there are no "which is NOT…" questions, and no question asks only for a bare exact date.
- **Difficulty is computed from the data, not guessed:** how famous the items are (tier 1–3), plus how close the right answer is to the wrong ones. For example, events far apart in time are easy and events close together are hard.
- Question types:
  - **History:** chronology (which happened first or most recently, out of 4 events), century, hand-written questions.
  - **Geography:** largest or smallest by area, which capital is furthest north or south, capital ↔ country, currency, continent, hand-written questions.

## Look and feel (NenQuiz palette)
Sand `#F5F0E8` background, ink `#1C1A16` text, gold `#C9963A` accent, green `#2E7D5B` for correct, terracotta `#B4552D` for wrong, DM Sans font. The tone is calm, warm and travel-flavoured: "like Duolingo, but less annoying". No guilt-trip nagging.

## Later ideas (not in v1)
Daily challenge, a timeline game where players drag events into order, a map game, leagues, Spanish translations, and a destination filter ("know Lisbon before you land").
