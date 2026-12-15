-- D1 fix: Denmark has no area in the clean layer (GitHub issue #3, DQ-02).
-- RAW gumbel_quiz.country is never modified. The fill happens in SILVER and is recorded in
-- gumbel_quiz_silver.area_correction, so every area that differs from RAW has its sources and scope.
--
-- Value: 42,900 km², Denmark proper (without Greenland and the Faroe Islands).
--   World Bank AG.SRF.TOTL.K2 (DNK, 2024): 42,920 · Wikidata Q35 P2046: 42,925.46
--   Both catalogued sources agree (fact_verification dk area_km2 = 2of2), rounded to 3 significant
--   figures like the other areas (DQ-07), and the same value the quiz generator uses (questions.js).

create table if not exists gumbel_quiz_silver.area_correction (
  country_id     text primary key,
  area_km2       numeric not null check (area_km2 > 0),
  raw_area_km2   numeric,
  sources        text not null,
  scope          text not null,
  issue_ref      text not null,
  applied_at     timestamptz not null default now()
);
alter table gumbel_quiz_silver.area_correction enable row level security;

insert into gumbel_quiz_silver.area_correction (country_id, area_km2, raw_area_km2, sources, scope, issue_ref)
values ('dk', 42900, null,
  'World Bank AG.SRF.TOTL.K2 (DNK, 2024) 42,920; Wikidata Q35 P2046 42,925.46; rounded to 3 significant figures (DQ-07)',
  'Denmark proper; excludes Greenland and the Faroe Islands (same scope as both sources and questions.js)',
  'GitHub #3 · DQ-02')
on conflict (country_id) do nothing;

update gumbel_quiz_silver.country_clean c
   set area_km2 = a.area_km2, area_missing = false, size_class = 'standard'
  from gumbel_quiz_silver.area_correction a
 where a.country_id = c.country_id and c.area_km2 is null;

insert into gumbel_quiz_silver.area_anomaly (country_id, name, continent, area_km2, log10_area, high_outlier_linear, low_outlier_log, microstate, decision, corrected)
select c.country_id, c.name_raw, c.continent_raw, c.area_km2, round(log(c.area_km2), 3), false, false, false,
       'retain; within range (filled in silver, see area_correction)', 1
  from gumbel_quiz_silver.country_clean c
  join gumbel_quiz_silver.area_correction a on a.country_id = c.country_id
 where not exists (select 1 from gumbel_quiz_silver.area_anomaly x where x.country_id = c.country_id);

update gumbel_quiz_silver.dq_issue_log
   set treatment = 'Filled in SILVER: 42,900 km² (World Bank 42,920 and Wikidata 42,925 agree; both exclude Greenland). Source and scope in silver.area_correction; RAW unchanged',
       verified_by = 'country_clean area_missing = 0; area_correction row dk'
 where issue_id = 'DQ-02';

-- Check (expect: dk 42900 standard false; missing 0; gold total = RAW total + 42,900)
select c.country_id, c.area_km2, c.size_class, c.area_missing,
       (select count(*) from gumbel_quiz_silver.country_clean where area_km2 is null) as clean_missing,
       (select sum(total_area_km2) from gumbel_quiz_gold.continent_summary)
         - (select sum(area_km2) from gumbel_quiz.country) as gold_minus_raw
  from gumbel_quiz_silver.country_clean c where c.country_id = 'dk';
