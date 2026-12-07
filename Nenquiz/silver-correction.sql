-- SILVER correction · Supabase project startup-decision-analytics
-- RAW   = schema gumbel_quiz         (country, continent, question_sample, question_country) · never modified
-- SILVER = schema gumbel_quiz_silver (country_summary)
--
-- Problem (previous check): joining country → question_country repeats each country once per
--   question, so country measures (area) are double-counted (Europe 5,073,397 → 68,833,531 km²).
-- Output grain: ONE ROW PER COUNTRY (key = country_id).
-- Correction rule: aggregate the bridge to one row per country BEFORE joining; LEFT JOIN so every
--   country is kept; countries with no continent stay in, flagged as unresolved, never imputed.

-- ── 0. RAW fingerprint (run before AND after; results must match) ──
SELECT 'country' AS raw_table, COUNT(*) AS rows, md5(string_agg(t::text, '|' ORDER BY t::text)) AS fingerprint FROM gumbel_quiz.country t
UNION ALL SELECT 'continent', COUNT(*), md5(string_agg(t::text, '|' ORDER BY t::text)) FROM gumbel_quiz.continent t
UNION ALL SELECT 'question_sample', COUNT(*), md5(string_agg(t::text, '|' ORDER BY t::text)) FROM gumbel_quiz.question_sample t
UNION ALL SELECT 'question_country', COUNT(*), md5(string_agg(t::text, '|' ORDER BY t::text)) FROM gumbel_quiz.question_country t;

-- ── 1. Build SILVER (already run; rerunning rebuilds it from RAW) ──
CREATE SCHEMA IF NOT EXISTS gumbel_quiz_silver;
DROP TABLE IF EXISTS gumbel_quiz_silver.country_summary;
CREATE TABLE gumbel_quiz_silver.country_summary AS
WITH links_per_country AS (
  SELECT country_id, COUNT(*) AS question_count
  FROM gumbel_quiz.question_country
  GROUP BY country_id
)
SELECT
  c.id AS country_id, c.name, c.continent,
  CASE WHEN c.continent IS NULL THEN 'unresolved: no continent (transcontinental)'
       WHEN p.name IS NULL      THEN 'unresolved: continent not in parent table'
       ELSE 'resolved' END AS continent_status,
  c.area_km2,
  COALESCE(l.question_count, 0) AS question_count
FROM gumbel_quiz.country c
LEFT JOIN gumbel_quiz.continent p ON p.name = c.continent
LEFT JOIN links_per_country l ON l.country_id = c.id;
ALTER TABLE gumbel_quiz_silver.country_summary ADD PRIMARY KEY (country_id);
ALTER TABLE gumbel_quiz_silver.country_summary ENABLE ROW LEVEL SECURITY;

-- ── 2. Validation: before (naive join on RAW) vs after (SILVER) ──
WITH naive AS (
  SELECT c.id, c.continent, c.area_km2, qc.question_id
  FROM gumbel_quiz.country c LEFT JOIN gumbel_quiz.question_country qc ON qc.country_id = c.id
), silver AS (SELECT * FROM gumbel_quiz_silver.country_summary)
SELECT 'rows (expect 107 countries)' AS check_name,
       (SELECT COUNT(*) FROM naive)::text AS before_naive_join,
       (SELECT COUNT(*) FROM silver)::text AS after_silver
UNION ALL SELECT 'duplicate country keys (expect 0)',
       (SELECT (COUNT(*) - COUNT(DISTINCT id))::text FROM naive),
       (SELECT (COUNT(*) - COUNT(DISTINCT country_id))::text FROM silver)
UNION ALL SELECT 'unresolved continent rows kept (expect 6)',
       (SELECT COUNT(DISTINCT id)::text FROM naive WHERE continent IS NULL),
       (SELECT COUNT(*)::text FROM silver WHERE continent_status <> 'resolved')
UNION ALL SELECT 'Europe area km² (expect 5,073,397)',
       (SELECT ROUND(SUM(area_km2))::text FROM naive WHERE continent = 'Europe' AND area_km2 IS NOT NULL),
       (SELECT ROUND(SUM(area_km2))::text FROM silver WHERE continent = 'Europe' AND area_km2 IS NOT NULL)
UNION ALL SELECT 'all-country area km² (RAW = 124,271,097)',
       (SELECT ROUND(SUM(area_km2))::text FROM naive),
       (SELECT ROUND(SUM(area_km2))::text FROM silver)
UNION ALL SELECT 'question links (expect 1,200)',
       (SELECT COUNT(question_id)::text FROM naive),
       (SELECT SUM(question_count)::text FROM silver);

-- ── 3. Unresolved records, kept and visible ──
SELECT country_id, name, continent, continent_status, area_km2, question_count
FROM gumbel_quiz_silver.country_summary
WHERE continent_status <> 'resolved'
ORDER BY name;
