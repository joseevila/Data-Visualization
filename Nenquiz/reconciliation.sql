-- ============================================================================
-- RAW → SILVER → GOLD reconciliation · Gumbel Quiz · project startup-decision-analytics
-- Read-only. Each control is compared only at its own grain (never adding counts across grains).
-- ============================================================================


-- ── 1. COMPARISON TABLE ─────────────────────────────────────────────────────
SELECT * FROM (VALUES
 (1,'country','Country rows',
   (SELECT COUNT(*) FROM gumbel_quiz.country)::numeric,
   (SELECT COUNT(*) FROM gumbel_quiz_silver.country_clean)::numeric,
   (SELECT COUNT(*) FROM gumbel_quiz_gold.country_profile)::numeric),
 (2,'country','Duplicate country ids',
   (SELECT COUNT(*) - COUNT(DISTINCT id) FROM gumbel_quiz.country)::numeric,
   (SELECT COUNT(*) - COUNT(DISTINCT country_id) FROM gumbel_quiz_silver.country_clean)::numeric,
   (SELECT COUNT(*) - COUNT(DISTINCT country_id) FROM gumbel_quiz_gold.country_profile)::numeric),
 (3,'country','Total area km² (measure; RAW + documented corrections)',
   (SELECT SUM(area_km2) FROM gumbel_quiz.country) + (SELECT COALESCE(SUM(area_km2),0) FROM gumbel_quiz_silver.area_correction),
   (SELECT SUM(area_km2) FROM gumbel_quiz_silver.country_clean),
   (SELECT SUM(area_km2) FROM gumbel_quiz_gold.country_profile)),
 (4,'country','Countries with no area (RAW minus documented corrections)',
   (SELECT COUNT(*) FILTER (WHERE area_km2 IS NULL) FROM gumbel_quiz.country)::numeric
     - (SELECT COUNT(*) FROM gumbel_quiz_silver.area_correction),
   (SELECT COUNT(*) FILTER (WHERE area_missing) FROM gumbel_quiz_silver.country_clean)::numeric,
   (SELECT COUNT(*) FILTER (WHERE size_class = 'unknown') FROM gumbel_quiz_gold.country_profile)::numeric),
 (5,'country','Countries in typical-size metric (RAW + documented corrections)',
   (SELECT COUNT(area_km2) FROM gumbel_quiz.country)::numeric
     + (SELECT COUNT(*) FROM gumbel_quiz_silver.area_correction),
   (SELECT COUNT(*) FROM gumbel_quiz_silver.area_anomaly)::numeric,
   (SELECT countries FROM gumbel_quiz_gold.area_metric_before_after WHERE version LIKE 'after%')::numeric),
 (6,'country','Continent NULL / Unassigned',
   (SELECT COUNT(*) FILTER (WHERE continent IS NULL) FROM gumbel_quiz.country)::numeric,
   (SELECT COUNT(*) FILTER (WHERE continent_raw IS NULL) FROM gumbel_quiz_silver.country_clean)::numeric,
   (SELECT countries FROM gumbel_quiz_gold.continent_summary WHERE continent LIKE 'Unassigned%')::numeric),
 (7,'country','Names starting lowercase "the"',
   (SELECT COUNT(*) FILTER (WHERE name ~ '^the ') FROM gumbel_quiz.country)::numeric,
   (SELECT COUNT(*) FILTER (WHERE name_display ~* '^the ') FROM gumbel_quiz_silver.country_clean)::numeric,
   (SELECT COUNT(*) FILTER (WHERE country ~* '^the ') FROM gumbel_quiz_gold.country_profile)::numeric),
 (8,'country','Currency name present / shown',
   (SELECT COUNT(currency_name) FROM gumbel_quiz.country_currency)::numeric,
   (SELECT COUNT(*) FROM gumbel_quiz_silver.currency_resolved)
     + (SELECT COUNT(currency_name) FROM gumbel_quiz_silver.currency_quarantine),
   (SELECT COUNT(currency) FROM gumbel_quiz_gold.country_profile)::numeric),
 (9,'question','Question rows',
   (SELECT COUNT(*) FROM gumbel_quiz.question_sample)::numeric,
   (SELECT COUNT(*) FROM gumbel_quiz_silver.question_clean)::numeric, NULL),
 (10,'question','Duplicates removed',
   NULL, (SELECT COUNT(*) FROM gumbel_quiz_silver.question_duplicate_removed)::numeric, NULL),
 (11,'question-country link','Link rows / question_links',
   (SELECT COUNT(*) FROM gumbel_quiz.question_country)::numeric,
   (SELECT COUNT(*) FROM gumbel_quiz_silver.question_country_clean)::numeric,
   (SELECT SUM(question_count) FROM gumbel_quiz_gold.country_profile)::numeric),
 (12,'continent','Continent rows',
   (SELECT COUNT(*) FROM gumbel_quiz.continent)::numeric, NULL,
   (SELECT COUNT(*) FROM gumbel_quiz_gold.continent_summary)::numeric),
 (13,'continent','Countries summed over continents',
   (SELECT COUNT(*) FROM gumbel_quiz.country)::numeric, NULL,
   (SELECT SUM(countries) FROM gumbel_quiz_gold.continent_summary)::numeric)
) t(n, grain, control, raw, silver, gold) ORDER BY n;
-- Result:
--  1 107/107/107 · 2 0/0/0 · 3 124,271,097.44 all three · 4 1/1/1 · 5 106/106/100
--  6 6/6/6 · 7 5/0/0 · 8 97/97/37 · 9 300/300 · 10 0 removed · 11 1,200/1,200/1,200
--  12 6/–/7 · 13 107/–/107
-- Differences and the rule that explains each:
--  5  106 → 100   METRIC EXCLUSION: 6 microstates (<1,000 km²) left out of the typical-size
--                 metric only; they stay in SILVER and GOLD rows and in area totals.
--                 (106 not 107: Denmark has no area, DQ-02.)
--  7  5 → 0       STORED CORRECTION: display name drops lowercase "the"; name_raw kept (DQ-04).
--  8  97 → 37     QUARANTINE: 60 currency names shared by several countries are kept in
--                 silver.currency_quarantine but not shown as fact in GOLD (DQ-06).
--  12 6 → 7       LABEL: GOLD adds the "Unassigned (transcontinental)" row for 6 NULL continents
--                 (DQ-01); the 6 real continents are unchanged.


-- ── 2. FOCUSED INVESTIGATION: any country that differs RAW vs GOLD for an unexplained reason
WITH raw AS (
  SELECT c.id, c.area_km2, c.continent, cc.currency_name,
         (SELECT COUNT(*) FROM gumbel_quiz.question_country q WHERE q.country_id = c.id) AS links
  FROM gumbel_quiz.country c
  LEFT JOIN gumbel_quiz.country_currency cc ON cc.country_id = c.id
)
SELECT COALESCE(r.id, g.country_id) AS country_id,
       CASE WHEN g.country_id IS NULL THEN 'missing in GOLD'
            WHEN r.id IS NULL THEN 'extra in GOLD'
            WHEN r.area_km2 IS DISTINCT FROM g.area_km2 THEN 'area differs'
            WHEN r.links <> g.question_count THEN 'question links differ'
            WHEN COALESCE(r.continent, 'Unassigned (transcontinental)') <> g.continent THEN 'continent differs'
            WHEN g.currency IS NOT NULL AND g.currency IS DISTINCT FROM r.currency_name THEN 'currency differs'
       END AS unexplained_difference
FROM raw r
FULL JOIN gumbel_quiz_gold.country_profile g ON g.country_id = r.id
WHERE g.country_id IS NULL OR r.id IS NULL
   OR r.area_km2 IS DISTINCT FROM g.area_km2
   OR r.links <> g.question_count
   OR COALESCE(r.continent, 'Unassigned (transcontinental)') <> g.continent
   OR (g.currency IS NOT NULL AND g.currency IS DISTINCT FROM r.currency_name);
-- Result: 0 rows → no unexplained difference at country level.


-- ── 3. FOCUSED CHECK on the biggest gap (currency 97 → 37) ──────────────────
SELECT 'RAW currency present' AS source, COUNT(currency_name) AS countries FROM gumbel_quiz.country_currency
UNION ALL SELECT 'GOLD shown (resolved)', COUNT(currency) FROM gumbel_quiz_gold.country_profile
UNION ALL SELECT 'GOLD hidden: ' || p.currency_status, COUNT(*)
FROM gumbel_quiz_gold.country_profile p
JOIN gumbel_quiz.country_currency c ON c.country_id = p.country_id
WHERE c.currency_name IS NOT NULL AND p.currency IS NULL
GROUP BY p.currency_status;
-- Result: 97 = 37 shown + 60 hidden as "ambiguous (quarantined)" → fully explained.
