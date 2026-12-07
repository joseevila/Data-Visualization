-- Exercise 01 · Completeness profile · Gumbel Quiz · Supabase project startup-decision-analytics
-- Missing = NULL, blank ('') or whitespace-only. Valid zeros counted separately (numeric fields).
-- Denominator = rows in the field's own table. RAW is read only.
-- Tableau source: gumbel_quiz_gold.completeness_profile (filter missing_n > 0)

-- 1. Full profile (11 critical fields)
SELECT * FROM gumbel_quiz_gold.completeness_profile ORDER BY missing_pct DESC, table_name, field;
-- Result: currency_name 10/107 = 9.3% · continent 6/107 = 5.6% · area_km2 1/107 = 0.9% (valid zeros 0)
--         all other 8 fields 0% · blank 0 and whitespace-only 0 everywhere

-- 2. Read-only spot check on RAW: country.continent
SELECT COUNT(*) AS denominator,
  COUNT(*) FILTER (WHERE continent IS NULL) AS null_n,
  COUNT(*) FILTER (WHERE continent IS NOT NULL AND trim(continent) = '') AS blank_or_whitespace_n,
  ROUND(100.0 * COUNT(*) FILTER (WHERE continent IS NULL OR trim(continent) = '') / COUNT(*), 1) AS missing_pct,
  ROUND(100.0 * SUM(area_km2) FILTER (WHERE continent IS NULL) / SUM(area_km2), 1) AS share_of_total_area_pct,
  string_agg(name, ', ' ORDER BY name) FILTER (WHERE continent IS NULL) AS countries
FROM gumbel_quiz.country;
-- Result: 107 · 6 NULL · 0 blank · 5.6% · 17.5% of all area · Cyprus, Egypt, Georgia, Kazakhstan, Russia, Turkey
