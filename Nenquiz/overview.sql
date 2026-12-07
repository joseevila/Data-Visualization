-- ============================================================================
-- Level 1 · Executive overview · Gumbel Quiz · Supabase project startup-decision-analytics
-- Page: https://nenquiz-history.vercel.app/overview (snapshot of GOLD, 2026-12-01 22:29 UTC)
-- RAW extracts added (from nenquiz_questions.db via extract-bank.mjs, existing RAW untouched):
--   gumbel_quiz.event (82) · gumbel_quiz.question_type_count (26) · gumbel_quiz.question_event_mention (320)
-- GOLD views: bank_by_type · history_timeline · overview_kpis
-- ============================================================================

-- ── 1. Load checks ──────────────────────────────────────────────────────────
SELECT (SELECT COUNT(*) FROM gumbel_quiz.event)                      AS events,           -- 82
       (SELECT SUM(questions) FROM gumbel_quiz.question_type_count)  AS questions,        -- 1,000,000
       (SELECT SUM(mentions) FROM gumbel_quiz.question_event_mention) AS raw_mentions,    -- 1,599,242
       (SELECT SUM(mentions) FROM gumbel_quiz_gold.history_timeline)  AS gold_mentions;   -- 1,599,242

-- ── 2. KPIs shown on the overview (no filters) ──────────────────────────────
SELECT questions_total,                                                                   -- 1,000,000
       ROUND(100.0 * questions_history / questions_total, 1)       AS history_pct,          -- 40.0
       ROUND(100.0 * questions_easy / questions_total, 2)          AS easy_pct,             -- 33.34
       ROUND(100.0 * questions_medium / questions_total, 2)        AS medium_pct,           -- 33.33
       ROUND(100.0 * questions_hard / questions_total, 2)          AS hard_pct,             -- 33.33
       ROUND(100.0 * countries_clean / countries, 1)               AS clean_country_pct,    -- 30.8
       open_flags, countries_flagged,                                                     -- 77 · 74
       ROUND(100.0 * event_mentions_1800_plus / event_mentions, 1) AS mentions_after_1800_pct  -- 56.8
FROM gumbel_quiz_gold.overview_kpis;

-- ── 3. Filtered state: Category = History, Difficulty = Hard ────────────────
SELECT (SELECT SUM(questions) FROM gumbel_quiz_gold.bank_by_type
        WHERE category = 'history' AND difficulty = 3)                                          AS questions,      -- 133,290
       (SELECT ROUND(100.0 * SUM(mentions) FILTER (WHERE era = 'Modern (1800+)') / SUM(mentions), 1)
        FROM gumbel_quiz_gold.history_timeline WHERE difficulty = 3)                            AS after_1800_pct, -- 61.9
       (SELECT ROUND(100.0 * SUM(mentions) FILTER (WHERE century_start = 1900) / SUM(mentions), 1)
        FROM gumbel_quiz_gold.history_timeline WHERE difficulty = 3)                            AS peak_1900s_pct; -- 39.0

-- ── 4. Time trend source (one row per century × difficulty) ─────────────────
SELECT century_start, era, difficulty, events, mentions
FROM gumbel_quiz_gold.history_timeline ORDER BY century_start, difficulty;
