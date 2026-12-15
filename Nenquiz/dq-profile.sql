-- Profile & improve quality · Gumbel Quiz · Supabase project startup-decision-analytics
-- RAW    gumbel_quiz          country, continent, question_sample, question_country, country_currency (never modified)
-- SILVER gumbel_quiz_silver   country_clean (fixes + flags), dq_issue_log (7 issues), plus earlier tables
-- GOLD   gumbel_quiz_gold     country_profile, continent_summary, dq_overview  ← connect Tableau to these

-- ── 1. PROFILE RAW (read-only) ──
SELECT
  COUNT(*) AS countries,
  COUNT(*) FILTER (WHERE c.continent IS NULL) AS null_continent,            -- 6
  COUNT(*) FILTER (WHERE c.area_km2 IS NULL) AS null_area,                  -- 1
  COUNT(*) FILTER (WHERE cc.currency_name IS NULL) AS null_currency,        -- 10
  COUNT(*) - COUNT(DISTINCT c.id) AS dup_ids,                               -- 0
  COUNT(*) - COUNT(DISTINCT lower(c.name)) AS dup_names,                    -- 0
  COUNT(*) FILTER (WHERE c.id !~ '^[a-z]{2}$') AS bad_id_format,            -- 0
  COUNT(*) FILTER (WHERE c.name ~ '^the ') AS name_starts_lowercase_the,    -- 5
  COUNT(*) FILTER (WHERE c.name <> trim(c.name)) AS name_untrimmed,         -- 0
  COUNT(*) FILTER (WHERE c.area_km2 <= 0) AS area_not_positive,             -- 0
  COUNT(*) FILTER (WHERE c.area_km2 < 1000) AS area_under_1000_km2,         -- 6
  COUNT(*) FILTER (WHERE c.area_km2 IS NOT NULL AND c.area_km2 % 1000 <> 0) AS area_not_rounded_1000, -- 18
  (SELECT COUNT(*) FROM gumbel_quiz.question_sample q
    WHERE split_part(q.key, ':', 1) <> CASE q.type WHEN 'latitude' THEN 'lat' ELSE q.type END) AS type_key_mismatch, -- 0
  (SELECT COUNT(*) FROM gumbel_quiz.question_sample q
    WHERE array_length(string_to_array(split_part(q.key, ':', 3), ','), 1) <> 4) AS questions_not_4_countries      -- 0
FROM gumbel_quiz.country c
LEFT JOIN gumbel_quiz.country_currency cc ON cc.country_id = c.id;

-- ── 2. ISSUE LOG (what was found, how many rows, what was done) ──
SELECT * FROM gumbel_quiz_gold.dq_overview ORDER BY issue_id;

-- ── 3. BEFORE (RAW) vs AFTER (GOLD) ──
SELECT 'rows (one per country)' AS check_name, (SELECT COUNT(*) FROM gumbel_quiz.country)::text AS raw_before, (SELECT COUNT(*) FROM gumbel_quiz_gold.country_profile)::text AS gold_after
UNION ALL SELECT 'duplicate country ids', (SELECT (COUNT(*)-COUNT(DISTINCT id))::text FROM gumbel_quiz.country), (SELECT (COUNT(*)-COUNT(DISTINCT country_id))::text FROM gumbel_quiz_gold.country_profile)
UNION ALL SELECT 'blank continent in output', (SELECT COUNT(*)::text FROM gumbel_quiz.country WHERE continent IS NULL), (SELECT COUNT(*)::text FROM gumbel_quiz_gold.country_profile WHERE continent IS NULL)
UNION ALL SELECT 'names starting "the "', (SELECT COUNT(*)::text FROM gumbel_quiz.country WHERE name ~ '^the '), (SELECT COUNT(*)::text FROM gumbel_quiz_gold.country_profile WHERE country ~* '^the ')
UNION ALL SELECT 'ambiguous currency shown as fact', (SELECT COUNT(*)::text FROM gumbel_quiz_silver.currency_quarantine WHERE currency_name IS NOT NULL), (SELECT COUNT(*)::text FROM gumbel_quiz_gold.country_profile WHERE currency_status <> 'resolved' AND currency IS NOT NULL)
UNION ALL SELECT 'microstates kept (flagged)', (SELECT COUNT(*)::text FROM gumbel_quiz.country WHERE area_km2 < 1000), (SELECT COUNT(*)::text FROM gumbel_quiz_gold.country_profile WHERE size_class LIKE 'microstate%')
UNION ALL SELECT 'total area km² (measure; RAW + documented corrections)', (SELECT (ROUND(SUM(area_km2)) + (SELECT COALESCE(SUM(area_km2),0) FROM gumbel_quiz_silver.area_correction))::text FROM gumbel_quiz.country), (SELECT SUM(total_area_km2)::text FROM gumbel_quiz_gold.continent_summary)
UNION ALL SELECT 'question links (measure)', (SELECT COUNT(*)::text FROM gumbel_quiz.question_country), (SELECT SUM(question_links)::text FROM gumbel_quiz_gold.continent_summary)
UNION ALL SELECT 'countries across continents', (SELECT COUNT(*)::text FROM gumbel_quiz.country), (SELECT SUM(countries)::text FROM gumbel_quiz_gold.continent_summary);
-- Result: 107→107 · 0→0 · 6→0 · 5→0 · 60→0 · 6→6 · 124,313,997→124,313,997 (incl. Denmark 42,900, GitHub #3) · 1,200→1,200 · 107→107

-- ── 4. RAW UNCHANGED (same fingerprints before and after) ──
SELECT 'country' AS raw_table, COUNT(*) AS rows, md5(string_agg(t::text, '|' ORDER BY t::text)) AS fingerprint FROM gumbel_quiz.country t
UNION ALL SELECT 'continent', COUNT(*), md5(string_agg(t::text, '|' ORDER BY t::text)) FROM gumbel_quiz.continent t
UNION ALL SELECT 'question_sample', COUNT(*), md5(string_agg(t::text, '|' ORDER BY t::text)) FROM gumbel_quiz.question_sample t
UNION ALL SELECT 'question_country', COUNT(*), md5(string_agg(t::text, '|' ORDER BY t::text)) FROM gumbel_quiz.question_country t
UNION ALL SELECT 'country_currency', COUNT(*), md5(string_agg(t::text, '|' ORDER BY t::text)) FROM gumbel_quiz.country_currency t;
-- country a2185744… · continent ad89e0f7… · question_sample a3e1233b… · question_country 5ed3d2e1… · country_currency e98b279e…
