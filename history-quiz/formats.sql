-- ============================================================================
-- Exercise 03 · Types, formats and domains · Gumbel Quiz
-- Supabase project: startup-decision-analytics · paste the whole file into SQL Editor and Run
-- RAW    gumbel_quiz          read only, never modified
-- SILVER gumbel_quiz_silver   country_std, question_std, format_rule_summary
-- Lineage: every *_raw column keeps the original value next to its *_std value.
-- Nothing is guessed: values that cannot be converted safely are left NULL and flagged.
-- Dates: the dataset has no date fields, so no date rule applies.
-- Safe to rerun: no DROP, no UPDATE, no DELETE.
-- ============================================================================


-- ── 1. PROFILE RAW: small frequency tables (read-only) ──────────────────────
SELECT 'continent' AS field, COALESCE(continent, '<NULL>') AS value, COUNT(*) AS n
FROM gumbel_quiz.country GROUP BY 2
UNION ALL
SELECT 'id format', CASE WHEN id ~ '^[a-z]{2}$' THEN '2 lowercase letters' ELSE 'other: ' || id END, COUNT(*)
FROM gumbel_quiz.country GROUP BY 2
UNION ALL
SELECT 'name start', CASE WHEN name ~ '^[a-z]' THEN 'lowercase start' ELSE 'capitalised' END, COUNT(*)
FROM gumbel_quiz.country GROUP BY 2
UNION ALL
SELECT 'area format', CASE WHEN area_km2 IS NULL THEN 'NULL'
                           WHEN area_km2 <> round(area_km2) THEN 'decimal'
                           ELSE 'whole km²' END, COUNT(*)
FROM gumbel_quiz.country GROUP BY 2
UNION ALL
SELECT 'currency', CASE WHEN currency_name IS NULL THEN 'NULL'
                        WHEN currency_name <> trim(currency_name) THEN 'untrimmed'
                        ELSE 'clean' END, COUNT(*)
FROM gumbel_quiz.country_currency GROUP BY 2
UNION ALL
SELECT 'type / key prefix', type || ' / ' || split_part(key, ':', 1), COUNT(*)
FROM gumbel_quiz.question_sample GROUP BY 2
UNION ALL
SELECT 'type : direction code', type || ' : ' || split_part(key, ':', 2), COUNT(*)
FROM gumbel_quiz.question_sample GROUP BY 2
ORDER BY 1, 2;
-- Result: continent 6 valid values + 6 NULL (no spelling variants) · 107 ids are 2 lowercase letters
--         5 names start with lowercase "the" · area 105 whole, 1 decimal (Vatican 0.44), 1 NULL
--         currency 97 clean, 10 NULL · type "latitude" vs key prefix "lat" · direction codes n/s/max/min


-- ── 2. BUILD SILVER: countries (R1–R5) ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS gumbel_quiz_silver.country_std AS
SELECT
  -- R1 identifier: trim, lowercase, must be exactly 2 letters
  c.id AS id_raw,
  CASE WHEN lower(trim(c.id)) ~ '^[a-z]{2}$' THEN lower(trim(c.id)) END AS id_std,
  -- R2 name: trim, capitalise the first letter
  c.name AS name_raw,
  upper(left(trim(c.name), 1)) || substr(trim(c.name), 2) AS name_std,
  -- R3 category: continent must exist in the continent table; NULL is flagged, not imputed
  c.continent AS continent_raw,
  CASE WHEN trim(c.continent) IN (SELECT name FROM gumbel_quiz.continent) THEN trim(c.continent) END AS continent_std,
  CASE WHEN c.continent IS NULL THEN 'unresolved: missing (transcontinental)'
       WHEN trim(c.continent) NOT IN (SELECT name FROM gumbel_quiz.continent) THEN 'unresolved: outside domain'
       ELSE 'ok' END AS continent_flag,
  -- R4 amount: convert to whole km² only when no rounding is needed
  c.area_km2 AS area_raw,
  CASE WHEN c.area_km2 = round(c.area_km2) THEN c.area_km2::bigint END AS area_km2_int,
  CASE WHEN c.area_km2 IS NULL THEN 'unresolved: missing'
       WHEN c.area_km2 <> round(c.area_km2)
         THEN 'failed conversion: not a whole km² (would round to ' || round(c.area_km2) || ')'
       ELSE 'ok' END AS area_flag,
  -- R5 text: trim, blank becomes NULL
  cc.currency_name AS currency_raw,
  NULLIF(trim(cc.currency_name), '') AS currency_std,
  CASE WHEN NULLIF(trim(cc.currency_name), '') IS NULL THEN 'unresolved: missing' ELSE 'ok' END AS currency_flag
FROM gumbel_quiz.country c
LEFT JOIN gumbel_quiz.country_currency cc ON cc.country_id = c.id;

ALTER TABLE gumbel_quiz_silver.country_std ENABLE ROW LEVEL SECURITY;


-- ── 3. BUILD SILVER: questions (R6–R7) ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS gumbel_quiz_silver.question_std AS
SELECT
  q.id,
  q.key  AS key_raw,
  q.type AS type_raw,
  -- R6 confirmed variant: key prefix "lat" means type "latitude" (type/key mismatch check = 0)
  split_part(q.key, ':', 1) AS key_prefix_raw,
  CASE split_part(q.key, ':', 1) WHEN 'lat' THEN 'latitude' WHEN 'area' THEN 'area' END AS key_type_std,
  -- R7 direction code to words, only when the code is valid for its question type
  split_part(q.key, ':', 2) AS direction_raw,
  CASE WHEN q.type = 'latitude' AND split_part(q.key, ':', 2) = 'n'   THEN 'north'
       WHEN q.type = 'latitude' AND split_part(q.key, ':', 2) = 's'   THEN 'south'
       WHEN q.type = 'area'     AND split_part(q.key, ':', 2) = 'max' THEN 'largest'
       WHEN q.type = 'area'     AND split_part(q.key, ':', 2) = 'min' THEN 'smallest'
  END AS direction_std
FROM gumbel_quiz.question_sample q;

ALTER TABLE gumbel_quiz_silver.question_std ENABLE ROW LEVEL SECURITY;


-- ── 4. SUMMARY BY RULE: changed / unchanged / unresolved ────────────────────
CREATE OR REPLACE VIEW gumbel_quiz_silver.format_rule_summary WITH (security_invoker = true) AS
SELECT 'R1 country id: trim, lowercase, 2 letters' AS rule,
  COUNT(*) FILTER (WHERE id_std IS NOT NULL AND id_std <> id_raw) AS changed,
  COUNT(*) FILTER (WHERE id_std = id_raw)                         AS unchanged,
  COUNT(*) FILTER (WHERE id_std IS NULL)                          AS unresolved
FROM gumbel_quiz_silver.country_std
UNION ALL
SELECT 'R2 country name: capitalise first letter',
  COUNT(*) FILTER (WHERE name_std <> name_raw),
  COUNT(*) FILTER (WHERE name_std = name_raw), 0
FROM gumbel_quiz_silver.country_std
UNION ALL
SELECT 'R3 continent: must be in continent table',
  COUNT(*) FILTER (WHERE continent_std IS NOT NULL AND continent_std <> continent_raw),
  COUNT(*) FILTER (WHERE continent_std = continent_raw),
  COUNT(*) FILTER (WHERE continent_flag <> 'ok')
FROM gumbel_quiz_silver.country_std
UNION ALL
SELECT 'R4 area: to whole km², no rounding',
  0,
  COUNT(*) FILTER (WHERE area_flag = 'ok'),
  COUNT(*) FILTER (WHERE area_flag <> 'ok')
FROM gumbel_quiz_silver.country_std
UNION ALL
SELECT 'R5 currency: trim, blank to NULL',
  COUNT(*) FILTER (WHERE currency_raw IS NOT NULL AND currency_std IS DISTINCT FROM currency_raw),
  COUNT(*) FILTER (WHERE currency_std = currency_raw),
  COUNT(*) FILTER (WHERE currency_flag <> 'ok')
FROM gumbel_quiz_silver.country_std
UNION ALL
SELECT 'R6 key prefix: lat to latitude',
  COUNT(*) FILTER (WHERE key_type_std <> key_prefix_raw),
  COUNT(*) FILTER (WHERE key_type_std = key_prefix_raw),
  COUNT(*) FILTER (WHERE key_type_std IS NULL OR key_type_std <> type_raw)
FROM gumbel_quiz_silver.question_std
UNION ALL
SELECT 'R7 direction: n/s/max/min to words',
  COUNT(*) FILTER (WHERE direction_std IS NOT NULL), 0,
  COUNT(*) FILTER (WHERE direction_std IS NULL)
FROM gumbel_quiz_silver.question_std;

SELECT * FROM gumbel_quiz_silver.format_rule_summary;
-- Result (changed / unchanged / unresolved):
--   R1 0/107/0 · R2 5/102/0 · R3 0/101/6 · R4 0/105/2 · R5 0/97/10 · R6 150/150/0 · R7 300/0/0
--   Total: 455 changed · 18 flagged


-- ── 5. BEFORE / AFTER EXAMPLES ──────────────────────────────────────────────
-- Changed row: "the Netherlands" → "The Netherlands"
SELECT id_raw, name_raw, name_std, continent_std, area_km2_int, currency_std
FROM gumbel_quiz_silver.country_std WHERE id_raw = 'nl';

-- Failed conversion, flagged: Vatican City 0.44 km² would round to 0, so area_km2_int stays NULL
SELECT id_raw, name_raw, area_raw, area_km2_int, area_flag
FROM gumbel_quiz_silver.country_std WHERE id_raw = 'va';

-- Question row: lat → latitude, n → north
SELECT id, key_raw, key_prefix_raw, key_type_std, direction_raw, direction_std
FROM gumbel_quiz_silver.question_std WHERE key_raw = 'lat:n:es,gb,gr,no';


-- ── 6. TABLEAU CHECK: same counts the calculated field should show ──────────
SELECT CASE WHEN continent IS NULL THEN 'Missing'
            WHEN continent = 'Unassigned (transcontinental)' THEN 'Flagged: no single continent'
            WHEN continent IN ('Africa','Asia','Europe','North America','South America','Oceania') THEN 'Valid'
            ELSE 'Outside domain' END AS continent_domain_check,
       COUNT(*) AS countries
FROM gumbel_quiz_gold.country_profile
GROUP BY 1 ORDER BY 2 DESC;
-- Result: Valid 101 · Flagged: no single continent 6 · (Missing 0 · Outside domain 0)


-- ── 7. RAW UNCHANGED: fingerprints must match the earlier run ───────────────
SELECT 'country' AS raw_table, md5(string_agg(t::text, '|' ORDER BY t::text)) AS fingerprint FROM gumbel_quiz.country t
UNION ALL SELECT 'country_currency', md5(string_agg(t::text, '|' ORDER BY t::text)) FROM gumbel_quiz.country_currency t
UNION ALL SELECT 'question_sample',  md5(string_agg(t::text, '|' ORDER BY t::text)) FROM gumbel_quiz.question_sample t;
-- Result: country a21857441dde96993de611635e6ae587 · country_currency e98b279ec1077c94f29dcba440ba6586
--         question_sample a3e1233bab4c8e363e8aa0fb38fb50f0
