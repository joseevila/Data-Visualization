-- ============================================================================
-- Exercise 04 · Ranges and anomalies · Gumbel Quiz
-- Supabase project: startup-decision-analytics · paste into SQL Editor and Run
-- Field: gumbel_quiz.country.area_km2 (106 values; Denmark NULL handled in completeness)
-- RAW read only · SILVER gumbel_quiz_silver.area_anomaly · GOLD gumbel_quiz_gold.area_metric_before_after
-- Treatment: no record deleted, none corrected (every extreme matches the real area).
--   Microstates (< 1,000 km²) are excluded from the "typical country size" metric only.
-- Safe to rerun: no DROP, no UPDATE, no DELETE.
-- ============================================================================


-- ── 1. DISTRIBUTION OF RAW (read-only) ──────────────────────────────────────
SELECT COUNT(area_km2) AS countries,
       MIN(area_km2) AS min_km2,
       percentile_cont(0.25) WITHIN GROUP (ORDER BY area_km2) AS q1,
       percentile_cont(0.50) WITHIN GROUP (ORDER BY area_km2) AS median,
       percentile_cont(0.75) WITHIN GROUP (ORDER BY area_km2) AS q3,
       ROUND(AVG(area_km2)) AS mean_km2,
       MAX(area_km2) AS max_km2
FROM gumbel_quiz.country;
-- Result: 106 · min 0.44 · Q1 104,750 · median 367,500 · Q3 1,082,000 · mean 1,172,369 · max 17,098,000
-- Upper IQR fence = Q3 + 1.5 × IQR = 2,547,875 km²


-- ── 2. EXTREME VALUES AND THEIR RECORDS (read-only) ─────────────────────────
(SELECT 'largest' AS side, id, name, continent, area_km2 FROM gumbel_quiz.country
 WHERE area_km2 IS NOT NULL ORDER BY area_km2 DESC LIMIT 5)
UNION ALL
(SELECT 'smallest', id, name, continent, area_km2 FROM gumbel_quiz.country
 WHERE area_km2 IS NOT NULL ORDER BY area_km2 LIMIT 5);
-- Largest: Russia 17,098,000 · Canada 9,985,000 · United States 9,834,000 · China 9,597,000 · Brazil 8,516,000
-- Smallest: Vatican City 0.44 · Monaco 2 · San Marino 61 · Liechtenstein 160 · Malta 316
-- All match the real official areas → legitimate observations, not errors.


-- ── 3. BUILD SILVER: one row per country, outlier flags + decision ──────────
CREATE TABLE IF NOT EXISTS gumbel_quiz_silver.area_anomaly AS
WITH s AS (
  SELECT percentile_cont(0.25) WITHIN GROUP (ORDER BY area_km2)      AS q1,
         percentile_cont(0.75) WITHIN GROUP (ORDER BY area_km2)      AS q3,
         percentile_cont(0.25) WITHIN GROUP (ORDER BY log(area_km2)) AS lq1,
         percentile_cont(0.75) WITHIN GROUP (ORDER BY log(area_km2)) AS lq3
  FROM gumbel_quiz.country WHERE area_km2 IS NOT NULL
)
SELECT c.id AS country_id, c.name, c.continent, c.area_km2,
       round(log(c.area_km2), 3) AS log10_area,
       (c.area_km2 > s.q3 + 1.5 * (s.q3 - s.q1))               AS high_outlier_linear,
       (log(c.area_km2) < s.lq1 - 1.5 * (s.lq3 - s.lq1))       AS low_outlier_log,
       (c.area_km2 < 1000)                                     AS microstate,
       CASE WHEN c.area_km2 < 1000 THEN 'retain; exclude from typical-size metric'
            WHEN c.area_km2 > s.q3 + 1.5 * (s.q3 - s.q1) THEN 'retain; real large country'
            WHEN log(c.area_km2) < s.lq1 - 1.5 * (s.lq3 - s.lq1) THEN 'retain; real small country'
            ELSE 'retain; within range' END                    AS decision,
       0 AS corrected
FROM gumbel_quiz.country c CROSS JOIN s
WHERE c.area_km2 IS NOT NULL;

ALTER TABLE gumbel_quiz_silver.area_anomaly ENABLE ROW LEVEL SECURITY;

SELECT decision, COUNT(*) AS countries, string_agg(name, ', ' ORDER BY area_km2) AS examples
FROM gumbel_quiz_silver.area_anomaly GROUP BY decision ORDER BY countries;
-- retain; real small country 1 (Luxembourg)
-- retain; exclude from typical-size metric 6 (Vatican City, Monaco, San Marino, Liechtenstein, Malta, Andorra)
-- retain; real large country 9 (Kazakhstan … Russia) · retain; within range 90 · corrected 0 · deleted 0


-- ── 4. GOLD: metric before vs after (metric exclusion, not deletion) ────────
CREATE OR REPLACE VIEW gumbel_quiz_gold.area_metric_before_after WITH (security_invoker = true) AS
SELECT 'before: all countries' AS version, COUNT(*) AS countries,
       MIN(area_km2) AS min_km2,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY area_km2) AS median_km2,
       ROUND(AVG(area_km2)) AS mean_km2, MAX(area_km2) AS max_km2, SUM(area_km2) AS total_km2
FROM gumbel_quiz_silver.area_anomaly
UNION ALL
SELECT 'after: typical-size metric (microstates excluded)', COUNT(*),
       MIN(area_km2),
       percentile_cont(0.5) WITHIN GROUP (ORDER BY area_km2),
       ROUND(AVG(area_km2)), MAX(area_km2), SUM(area_km2)
FROM gumbel_quiz_silver.area_anomaly WHERE NOT microstate;

SELECT * FROM gumbel_quiz_gold.area_metric_before_after;
-- before: 106 · min 0.44 · median 367,500 · mean 1,172,369 · max 17,098,000
-- after:  100 · min 2,590 · median 422,500 · mean 1,242,701 · max 17,098,000
-- The 6 microstates are still in SILVER (106 rows) and still count in area totals.


-- ── 5. RETAINED EXTREME: Russia ─────────────────────────────────────────────
SELECT country_id, name, continent, area_km2, high_outlier_linear, decision
FROM gumbel_quiz_silver.area_anomaly WHERE country_id = 'ru';
-- 17,098,000 km² = Russia's official area. Largest country, so the true maximum, not an error.


-- ── 6. RAW UNCHANGED ────────────────────────────────────────────────────────
SELECT COUNT(*) AS rows, md5(string_agg(t::text, '|' ORDER BY t::text)) AS fingerprint FROM gumbel_quiz.country t;
-- 107 rows · a21857441dde96993de611635e6ae587
