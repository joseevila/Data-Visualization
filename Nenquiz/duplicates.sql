-- Exercise 02 · Duplicates or legitimate repeated events? · Gumbel Quiz · project startup-decision-analytics
-- RAW gumbel_quiz.question_sample (300) is read only. Correction lives in gumbel_quiz_silver.
-- Rule: an ACCIDENTAL COPY = same content_key (type + direction + country set, sorted), whatever the id
--       or country order. Keep the lowest id (deterministic); log the rest in question_duplicate_removed.
--       LEGITIMATE repeats: the same country in many questions; same set with another type/direction;
--       questions sharing 3 of 4 countries (different answer).

-- 1. Three levels of "duplicate" in RAW (read-only)
WITH n AS (SELECT id, type, key, split_part(key,':',2) AS dir,
  (SELECT string_agg(x, ',' ORDER BY x) FROM unnest(string_to_array(split_part(key,':',3), ',')) x) AS cset
  FROM gumbel_quiz.question_sample)
SELECT
  (SELECT COUNT(*) - COUNT(DISTINCT (type, key)) FROM n)      AS exact_repeated_rows,      -- 0
  (SELECT COUNT(*) - COUNT(DISTINCT key) FROM n)              AS repeated_business_key,    -- 0
  (SELECT COUNT(*) - COUNT(DISTINCT (type, dir, cset)) FROM n) AS same_content_other_id,   -- 0
  (SELECT COUNT(*) - COUNT(DISTINCT country_id) FROM gumbel_quiz.question_country) AS repeated_country_in_links; -- 1,093 (legitimate)

-- 2. SILVER (already built): question_dedup (copy_rank, copies_in_raw), question_clean (copy_rank = 1),
--    question_duplicate_removed (removed_id, kept_id, reason), question_country_clean (links of kept questions)

-- 3. Before (RAW) vs after (SILVER)
SELECT 'questions' AS check_name, (SELECT COUNT(*) FROM gumbel_quiz.question_sample)::text AS raw_before, (SELECT COUNT(*) FROM gumbel_quiz_silver.question_clean)::text AS silver_after
UNION ALL SELECT 'same content, different id/order', (SELECT COUNT(*)::text FROM gumbel_quiz_silver.question_dedup WHERE copy_rank > 1), (SELECT (COUNT(*) - COUNT(DISTINCT content_key))::text FROM gumbel_quiz_silver.question_clean)
UNION ALL SELECT 'rows removed', '—', (SELECT COUNT(*)::text FROM gumbel_quiz_silver.question_duplicate_removed)
UNION ALL SELECT 'question-country links (measure)', (SELECT COUNT(*)::text FROM gumbel_quiz.question_country), (SELECT COUNT(*)::text FROM gumbel_quiz_silver.question_country_clean)
UNION ALL SELECT 'France links (legit repeat)', (SELECT COUNT(*)::text FROM gumbel_quiz.question_country WHERE country_id = 'fr'), (SELECT COUNT(*)::text FROM gumbel_quiz_silver.question_country_clean WHERE country_id = 'fr');
-- Result: 300→300 · 0→0 · 0 removed · 1,200→1,200 · 13→13

-- 4. Borderline case, retained: same type and direction, 3 of 4 countries shared
SELECT q.id, q.key, string_agg(c.name || ' ' || c.area_km2, ', ' ORDER BY c.area_km2) AS countries_smallest_first
FROM gumbel_quiz.question_sample q
JOIN gumbel_quiz.question_country qc ON qc.question_id = q.id
JOIN gumbel_quiz.country c ON c.id = qc.country_id
WHERE q.id IN (570760, 575268) GROUP BY q.id, q.key ORDER BY q.id;
-- 570760 area:min:bd,fi,gh,pl → answer Bangladesh · 575268 area:min:au,fi,gh,pl → answer Ghana

-- 5. RAW unchanged: question_sample fingerprint still a3e1233bab4c8e363e8aa0fb38fb50f0
SELECT md5(string_agg(t::text, '|' ORDER BY t::text)) FROM gumbel_quiz.question_sample t;
