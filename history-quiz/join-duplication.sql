-- Duplication caused by joins · run in Supabase (startup-decision-analytics) SQL editor. Read-only.
-- Measure: total land area (km²) of European countries.
-- Filter (identical in A and B): continent = 'Europe' AND area_km2 IS NOT NULL
-- Numeric rule (identical in A and B): SUM(area_km2), then ROUND to whole km².

-- 1. Baseline vs after the join: row counts and totals
WITH base AS (
  SELECT c.id, c.area_km2 FROM gumbel_quiz.country c
  WHERE c.continent = 'Europe' AND c.area_km2 IS NOT NULL
)
SELECT 'A · baseline (country grain)' AS version, COUNT(*) AS rows, COUNT(DISTINCT id) AS countries, ROUND(SUM(area_km2)) AS total_area_km2 FROM base
UNION ALL
SELECT 'B · after LEFT JOIN question_country', COUNT(*), COUNT(DISTINCT b.id), ROUND(SUM(b.area_km2))
FROM base b LEFT JOIN gumbel_quiz.question_country qc ON qc.country_id = b.id
ORDER BY 1;
-- Result: A = 30 rows, 5,073,397 km²   ·   B = 335 rows, 68,833,531 km² (13.6× inflated)

-- 2. One repeated key: France appears once per question that names it
SELECT c.id, c.name, c.area_km2, qc.question_id, q.key
FROM gumbel_quiz.country c
JOIN gumbel_quiz.question_country qc ON qc.country_id = c.id
JOIN gumbel_quiz.question_sample q ON q.id = qc.question_id
WHERE c.id = 'fr' ORDER BY qc.question_id;
-- Result: 13 rows, so France's 552,000 km² is counted 13 times (7,176,000 km²)

-- 3. Fix: collapse the bridge to one row per country BEFORE joining
SELECT ROUND(SUM(c.area_km2)) AS total_area_km2, COUNT(*) AS rows
FROM gumbel_quiz.country c
LEFT JOIN (SELECT country_id, COUNT(*) AS questions FROM gumbel_quiz.question_country GROUP BY country_id) qc
  ON qc.country_id = c.id
WHERE c.continent = 'Europe' AND c.area_km2 IS NOT NULL;
-- Result: back to 30 rows, 5,073,397 km²
