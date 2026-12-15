-- ============================================================================
-- GOLD data contract · Gumbel Quiz · Supabase project startup-decision-analytics
-- Layer used by the Tableau quality dashboard: schema gumbel_quiz_gold
-- Sources: RAW gumbel_quiz (read only) → SILVER gumbel_quiz_silver → GOLD
-- ============================================================================
--
-- DASHBOARD QUESTIONS
--   Q1 How big is each continent, and how many quiz questions cover it?   → continent_summary
--   Q2 Which countries are usable as clean facts, and which carry flags?  → country_profile
--   Q3 What quality issues exist, how many rows, and how were they treated? → dq_overview
--   Measures: country count, total area km², question links, rows affected, % of countries
--   Dimensions: continent, size_class, currency_status, issue dimension
--
-- OUTPUT 1 · country_profile
--   Grain: one row per country · Key: country_id (unique, not null)
--   country_id text (2 lowercase letters) · country text (display name, capitalised)
--   continent text (one of 6 continents or 'Unassigned (transcontinental)', never NULL)
--   area_km2 numeric (NULL allowed only if unknown; filled values come from silver.area_correction) · size_class text ('standard',
--   'microstate (<1,000 km²)', 'unknown') · currency text (NULL unless status = 'resolved')
--   currency_status text ('resolved', 'ambiguous (quarantined)', 'missing')
--   question_count bigint (≥ 0, links in RAW question_country) · dq_flags integer (≥ 0)
--   Unresolved: kept as rows, labelled or flagged; never imputed, never dropped.
--
-- OUTPUT 2 · continent_summary
--   Grain: one row per continent label · Key: continent (unique, not null)
--   countries bigint · total_area_km2 numeric (SUM of known areas, aggregated BEFORE joining
--   questions, so no double counting) · countries_missing_area bigint · question_links numeric
--   Unresolved: 6 transcontinental countries form their own 'Unassigned (transcontinental)' row.
--
-- OUTPUT 3 · dq_overview
--   Grain: one row per issue · Key: issue_id (unique, 'DQ-nn') · rows_affected integer ≥ 0
--   pct_of_countries numeric = rows_affected / 107 × 100 · treatment text (not null)
--
-- ACCEPTANCE CRITERIA (all must PASS)
--   A1 country_profile key unique and not null
--   A2 country_profile rows = RAW country rows                  (reconciliation)
--   A3 continent_summary.countries total = RAW country rows      (reconciliation)
--   A4 continent_summary.total_area_km2 total = RAW area total + documented corrections (silver.area_correction)
--   A5 continent_summary.question_links total = RAW links        (reconciliation, measure)
--   A6 question_count per country = RAW links per country        (row-level reconciliation)
--   A7 continent within domain, no NULL
--   A8 no currency shown unless currency_status = 'resolved'
--   A9 continent_summary and dq_overview keys unique
-- ============================================================================


-- VALIDATION QUERY (read-only): every row should say PASS
WITH checks AS (
  SELECT 'A1 country_profile key unique, not null' AS check_name,
         (SELECT COUNT(*) - COUNT(DISTINCT country_id) + COUNT(*) FILTER (WHERE country_id IS NULL)
          FROM gumbel_quiz_gold.country_profile)::numeric AS actual, 0::numeric AS expected
  UNION ALL
  SELECT 'A2 rows = RAW countries',
         (SELECT COUNT(*) FROM gumbel_quiz_gold.country_profile),
         (SELECT COUNT(*) FROM gumbel_quiz.country)
  UNION ALL
  SELECT 'A3 continent_summary countries = RAW countries',
         (SELECT SUM(countries) FROM gumbel_quiz_gold.continent_summary),
         (SELECT COUNT(*) FROM gumbel_quiz.country)
  UNION ALL
  SELECT 'A4 total area = RAW total area + documented corrections (km², rounded)',
         (SELECT ROUND(SUM(total_area_km2)) FROM gumbel_quiz_gold.continent_summary),
         (SELECT ROUND(SUM(area_km2)) FROM gumbel_quiz.country) + (SELECT COALESCE(SUM(area_km2),0) FROM gumbel_quiz_silver.area_correction)
  UNION ALL
  SELECT 'A5 question links = RAW links',
         (SELECT SUM(question_links) FROM gumbel_quiz_gold.continent_summary),
         (SELECT COUNT(*) FROM gumbel_quiz.question_country)
  UNION ALL
  SELECT 'A6 countries whose question_count ≠ RAW links',
         (SELECT COUNT(*) FROM gumbel_quiz_gold.country_profile p
          LEFT JOIN (SELECT country_id, COUNT(*) AS n FROM gumbel_quiz.question_country GROUP BY 1) r
                 ON r.country_id = p.country_id
          WHERE p.question_count <> COALESCE(r.n, 0)),
         0
  UNION ALL
  SELECT 'A7 continent outside domain or NULL',
         (SELECT COUNT(*) FROM gumbel_quiz_gold.country_profile
          WHERE continent IS NULL
             OR continent NOT IN (SELECT name FROM gumbel_quiz.continent UNION SELECT 'Unassigned (transcontinental)')),
         0
  UNION ALL
  SELECT 'A8 currency shown while not resolved',
         (SELECT COUNT(*) FROM gumbel_quiz_gold.country_profile
          WHERE currency IS NOT NULL AND currency_status <> 'resolved'),
         0
  UNION ALL
  SELECT 'A9 duplicate keys in continent_summary + dq_overview',
         (SELECT COUNT(*) - COUNT(DISTINCT continent) FROM gumbel_quiz_gold.continent_summary)
       + (SELECT COUNT(*) - COUNT(DISTINCT issue_id) FROM gumbel_quiz_gold.dq_overview),
         0
)
SELECT check_name, actual, expected,
       CASE WHEN actual = expected THEN 'PASS' ELSE 'FAIL' END AS result
FROM checks;
