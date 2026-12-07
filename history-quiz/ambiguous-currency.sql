-- Ambiguous data: country → currency · Supabase project startup-decision-analytics
-- RAW:    gumbel_quiz.country_currency (country_id, currency_name) · name only, no ISO code
-- SILVER: gumbel_quiz_silver.currency_resolved (37) · gumbel_quiz_silver.currency_quarantine (70)
-- Rule: a currency name is a reliable key only if exactly one country uses it. Nothing is invented.

-- 1. How ambiguous is the name? (read-only)
WITH n AS (SELECT currency_name, COUNT(*) AS countries FROM gumbel_quiz.country_currency
           WHERE currency_name IS NOT NULL GROUP BY 1)
SELECT
  (SELECT COUNT(*) FROM gumbel_quiz.country_currency) AS total_countries,                 -- 107
  (SELECT COUNT(*) FROM gumbel_quiz.country_currency WHERE currency_name IS NULL) AS missing_name, -- 10
  (SELECT COUNT(*) FROM n WHERE countries = 1) AS names_used_once,                         -- 37
  (SELECT COUNT(*) FROM n WHERE countries > 1) AS names_shared,                            -- 14
  (SELECT SUM(countries) FROM n WHERE countries > 1) AS countries_on_shared_names,         -- 60
  (SELECT string_agg(currency_name || ' ' || countries, ', ' ORDER BY countries DESC, currency_name)
   FROM n WHERE countries > 1) AS shared_names;

-- 2. Verification check (read-only): every expected value in the third column
SELECT 'RAW countries' AS check_name, (SELECT COUNT(*) FROM gumbel_quiz.country_currency)::text AS result, '107' AS expected
UNION ALL SELECT 'resolved (name used by 1 country)', (SELECT COUNT(*) FROM gumbel_quiz_silver.currency_resolved)::text, '37'
UNION ALL SELECT 'quarantined', (SELECT COUNT(*) FROM gumbel_quiz_silver.currency_quarantine)::text, '70'
UNION ALL SELECT 'resolved + quarantined = RAW', ((SELECT COUNT(*) FROM gumbel_quiz_silver.currency_resolved) + (SELECT COUNT(*) FROM gumbel_quiz_silver.currency_quarantine) = (SELECT COUNT(*) FROM gumbel_quiz.country_currency))::text, 'true'
UNION ALL SELECT 'countries in both tables', (SELECT COUNT(*) FROM gumbel_quiz_silver.currency_resolved r JOIN gumbel_quiz_silver.currency_quarantine q USING (country_id))::text, '0'
UNION ALL SELECT 'SILVER ids not in RAW (invented)', (SELECT COUNT(*) FROM (SELECT country_id FROM gumbel_quiz_silver.currency_resolved UNION ALL SELECT country_id FROM gumbel_quiz_silver.currency_quarantine) s WHERE NOT EXISTS (SELECT 1 FROM gumbel_quiz.country_currency c WHERE c.country_id = s.country_id))::text, '0'
UNION ALL SELECT 'values changed vs RAW', (SELECT COUNT(*) FROM gumbel_quiz_silver.currency_quarantine q JOIN gumbel_quiz.country_currency c USING (country_id) WHERE q.currency_name IS DISTINCT FROM c.currency_name)::text, '0';

-- 3. Quarantined records, with original id, original value and reason
SELECT q.country_id, c.name, q.currency_name, q.reason, q.countries_sharing_name
FROM gumbel_quiz_silver.currency_quarantine q
JOIN gumbel_quiz.country c ON c.id = q.country_id
ORDER BY q.countries_sharing_name DESC NULLS LAST, q.currency_name, c.name;

-- How SILVER was built (already run; shown for documentation)
-- CREATE TABLE gumbel_quiz_silver.currency_resolved AS
--   SELECT country_id, currency_name FROM gumbel_quiz.country_currency cc
--   WHERE currency_name IS NOT NULL
--     AND (SELECT COUNT(*) FROM gumbel_quiz.country_currency x WHERE x.currency_name = cc.currency_name) = 1;
-- CREATE TABLE gumbel_quiz_silver.currency_quarantine AS
--   SELECT cc.country_id, cc.currency_name,
--          CASE WHEN cc.currency_name IS NULL THEN 'missing: no currency name in source'
--               ELSE 'ambiguous: name shared by ' || n.countries || ' countries; no ISO code to tell them apart' END AS reason,
--          n.countries AS countries_sharing_name, now() AS quarantined_at
--   FROM gumbel_quiz.country_currency cc
--   LEFT JOIN (SELECT currency_name, COUNT(*) AS countries FROM gumbel_quiz.country_currency
--              WHERE currency_name IS NOT NULL GROUP BY 1) n ON n.currency_name = cc.currency_name
--   WHERE cc.currency_name IS NULL OR n.countries > 1;
