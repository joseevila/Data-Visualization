-- Adversarial check · Supabase project startup-decision-analytics · read-only
-- Question: how many questions mention each country?
-- Same inputs in both joins: gumbel_quiz.question_sample (300) and gumbel_quiz.country (107).
--   A · partial key: question key text CONTAINS the country code   (key LIKE '%' || id || '%')
--   B · full key:    exact match on the parsed country id          (question_country.country_id = id)

-- Verification check 1: matched / unmatched / measure (matched pairs)
WITH a AS (
  SELECT c.id, q.id AS qid FROM gumbel_quiz.country c
  LEFT JOIN gumbel_quiz.question_sample q ON q.key LIKE '%' || c.id || '%'
), b AS (
  SELECT c.id, qc.question_id AS qid FROM gumbel_quiz.country c
  LEFT JOIN gumbel_quiz.question_country qc ON qc.country_id = c.id
)
SELECT 'A · partial key (LIKE)' AS join_type,
  COUNT(qid) AS matched_pairs,
  COUNT(DISTINCT id) FILTER (WHERE qid IS NULL) AS unmatched_countries,
  COUNT(DISTINCT id) FILTER (WHERE qid IS NOT NULL) AS matched_countries
FROM a
UNION ALL
SELECT 'B · full key (exact id)', COUNT(qid),
  COUNT(DISTINCT id) FILTER (WHERE qid IS NULL),
  COUNT(DISTINCT id) FILTER (WHERE qid IS NOT NULL)
FROM b;
-- Result: A = 1,776 matched pairs · B = 1,200 · 0 unmatched countries in both

-- Check 2: which countries differ (the false matches)
WITH a AS (SELECT c.id, c.name, COUNT(q.id) AS n FROM gumbel_quiz.country c
           LEFT JOIN gumbel_quiz.question_sample q ON q.key LIKE '%' || c.id || '%' GROUP BY c.id, c.name),
     b AS (SELECT c.id, COUNT(qc.question_id) AS n FROM gumbel_quiz.country c
           LEFT JOIN gumbel_quiz.question_country qc ON qc.country_id = c.id GROUP BY c.id)
SELECT a.id, a.name, a.n AS partial_key_count, b.n AS full_key_count, a.n - b.n AS false_matches
FROM a JOIN b USING (id) WHERE a.n <> b.n ORDER BY false_matches DESC;
-- Result: la 154 vs 7 · ar 160 vs 17 · at 156 vs 13 · ma 108 vs 14 · in 61 vs 12 (576 false matches)

-- Check 3: one diagnostic case
SELECT q.id, q.key, c.id AS matched_country, c.name,
       (c.id = ANY (string_to_array(split_part(q.key, ':', 3), ','))) AS really_in_question
FROM gumbel_quiz.question_sample q
JOIN gumbel_quiz.country c ON q.key LIKE '%' || c.id || '%'
WHERE q.key = 'lat:n:es,gb,gr,no'
ORDER BY really_in_question, c.id;
-- Result: Spain, UK, Greece, Norway = true · Laos ("la" in "lat") and Austria ("at" in "lat") = false
