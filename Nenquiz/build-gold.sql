-- ============================================================================
-- Building GOLD from SILVER · Gumbel Quiz · Supabase project startup-decision-analytics
-- Reads ONLY gumbel_quiz_silver. RAW (gumbel_quiz) is not read or modified here.
-- Views use security_invoker = true: they run with the caller's rights, so SILVER's
-- row-level security still applies. No grants to anon/authenticated (access unchanged).
-- Safe to rerun: CREATE OR REPLACE only.
-- ============================================================================


-- ── 1. country_profile · grain: 1 row per country · key: country_id ─────────
-- Source: silver.country_clean (1 row per country, 107)
-- Join:   LEFT JOIN silver.currency_resolved on country_id (0 or 1 row per country)
--         → stays 1 row per country; countries without a resolved currency keep currency NULL.
CREATE OR REPLACE VIEW gumbel_quiz_gold.country_profile WITH (security_invoker = true) AS
SELECT cc.country_id,
       cc.name_display    AS country,
       cc.continent_label AS continent,          -- 'Unassigned (transcontinental)' instead of NULL
       cc.area_km2,                               -- Denmark filled in silver (area_correction, GitHub #3)
       cc.size_class,                             -- standard / microstate (<1,000 km²) / unknown
       r.currency_name    AS currency,            -- shown only when resolved
       cc.currency_status,                        -- resolved / ambiguous (quarantined) / missing
       cc.question_count,                         -- already aggregated per country in SILVER
       ((cc.continent_raw IS NULL)::int
        + cc.area_missing::int
        + (cc.currency_status <> 'resolved')::int) AS dq_flags   -- unresolved fields per row
FROM gumbel_quiz_silver.country_clean cc
LEFT JOIN gumbel_quiz_silver.currency_resolved r ON r.country_id = cc.country_id;


-- ── 2. continent_summary · grain: 1 row per continent label · key: continent ─
-- Source: silver.country_clean only. No join to questions: question_count is summed from
-- the per-country value, so area is never repeated per question (no double counting).
CREATE OR REPLACE VIEW gumbel_quiz_gold.continent_summary WITH (security_invoker = true) AS
SELECT continent_label                             AS continent,
       COUNT(*)                                    AS countries,
       SUM(area_km2)                               AS total_area_km2,     -- known areas only
       COUNT(*) FILTER (WHERE area_missing)        AS countries_missing_area,
       SUM(question_count)::numeric                AS question_links
FROM gumbel_quiz_silver.country_clean
GROUP BY continent_label;


-- ── 3. dq_overview · grain: 1 row per issue · key: issue_id ─────────────────
-- Source: silver.dq_issue_log; denominator = countries in silver.country_clean (107)
CREATE OR REPLACE VIEW gumbel_quiz_gold.dq_overview WITH (security_invoker = true) AS
SELECT l.issue_id, l.dimension, l.table_column, l.finding, l.rows_affected,
       ROUND(100.0 * l.rows_affected / (SELECT COUNT(*) FROM gumbel_quiz_silver.country_clean), 1)
         AS pct_of_countries,
       l.treatment
FROM gumbel_quiz_silver.dq_issue_log l;


-- ── 4. EVIDENCE: objects are views built from SILVER ────────────────────────
SELECT c.relname AS gold_object,
       CASE c.relkind WHEN 'v' THEN 'view' WHEN 'r' THEN 'table' END AS kind,
       c.reloptions::text AS options,
       (SELECT string_agg(DISTINCT d.refobjid::regclass::text, ', ')
        FROM pg_depend d JOIN pg_rewrite rw ON rw.oid = d.objid
        WHERE rw.ev_class = c.oid AND d.refobjid <> c.oid) AS reads_from
FROM pg_class c
WHERE c.relnamespace = 'gumbel_quiz_gold'::regnamespace
  AND c.relname IN ('country_profile', 'continent_summary', 'dq_overview')
ORDER BY 1;


-- ── 5. SAMPLE ROWS ──────────────────────────────────────────────────────────
SELECT * FROM gumbel_quiz_gold.country_profile WHERE country_id IN ('dk', 'fr', 'nl', 'ru', 'va') ORDER BY country_id;
SELECT * FROM gumbel_quiz_gold.continent_summary ORDER BY countries DESC;


-- ── 6. CONTRACT CHECKS → run the validation query in gold-contract.sql (A1–A9, all PASS)
-- Issue found while building (recorded and corrected):
--   continent_summary Europe area: old GOLD table had 5,073,397 (silently rounded);
--   the SILVER-built view gives 5,073,397.44 (Vatican City 0.44 km² kept exactly).
--   Cause: the old table was a rounded copy. Fix: GOLD is now a view on SILVER, unrounded.
--   All other rows of all three outputs matched the old tables exactly (EXCEPT both ways = 0).
