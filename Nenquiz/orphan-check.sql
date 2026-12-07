-- Orphaned keys: proposed relationship continent (parent) 1:N country (child)
-- Child reference: country.continent   ·   Expected parent key: continent.name
-- Paste into the Supabase SQL editor and run. Part 1 loads the data; part 2 is read-only.

-- ── Part 1: setup (creates its own schema; touches nothing else) ──
CREATE SCHEMA IF NOT EXISTS gumbel_quiz;
DROP TABLE IF EXISTS gumbel_quiz.country;
DROP TABLE IF EXISTS gumbel_quiz.continent;
CREATE TABLE gumbel_quiz.continent (name text PRIMARY KEY);
INSERT INTO gumbel_quiz.continent (name) VALUES
  ('Africa'), ('Asia'), ('Europe'), ('North America'), ('South America'), ('Oceania');
-- No foreign key on purpose: we are testing whether one would hold.
CREATE TABLE gumbel_quiz.country (id text PRIMARY KEY, name text NOT NULL, continent text);
INSERT INTO gumbel_quiz.country (id, name, continent) VALUES
  ('ru', 'Russia', NULL),
  ('ca', 'Canada', 'North America'),
  ('us', 'the United States', 'North America'),
  ('cn', 'China', 'Asia'),
  ('br', 'Brazil', 'South America'),
  ('au', 'Australia', 'Oceania'),
  ('in', 'India', 'Asia'),
  ('ar', 'Argentina', 'South America'),
  ('kz', 'Kazakhstan', NULL),
  ('dz', 'Algeria', 'Africa'),
  ('cd', 'DR Congo', 'Africa'),
  ('sa', 'Saudi Arabia', 'Asia'),
  ('mx', 'Mexico', 'North America'),
  ('id', 'Indonesia', 'Asia'),
  ('sd', 'Sudan', 'Africa'),
  ('ly', 'Libya', 'Africa'),
  ('ir', 'Iran', 'Asia'),
  ('mn', 'Mongolia', 'Asia'),
  ('pe', 'Peru', 'South America'),
  ('td', 'Chad', 'Africa'),
  ('ne', 'Niger', 'Africa'),
  ('ao', 'Angola', 'Africa'),
  ('ml', 'Mali', 'Africa'),
  ('za', 'South Africa', 'Africa'),
  ('co', 'Colombia', 'South America'),
  ('et', 'Ethiopia', 'Africa'),
  ('bo', 'Bolivia', 'South America'),
  ('mr', 'Mauritania', 'Africa'),
  ('eg', 'Egypt', NULL),
  ('tz', 'Tanzania', 'Africa'),
  ('ng', 'Nigeria', 'Africa'),
  ('ve', 'Venezuela', 'South America'),
  ('na', 'Namibia', 'Africa'),
  ('mz', 'Mozambique', 'Africa'),
  ('tr', 'Turkey', NULL),
  ('cl', 'Chile', 'South America'),
  ('zm', 'Zambia', 'Africa'),
  ('mm', 'Myanmar', 'Asia'),
  ('af', 'Afghanistan', 'Asia'),
  ('so', 'Somalia', 'Africa'),
  ('ua', 'Ukraine', 'Europe'),
  ('mg', 'Madagascar', 'Africa'),
  ('ke', 'Kenya', 'Africa'),
  ('fr', 'France', 'Europe'),
  ('ye', 'Yemen', 'Asia'),
  ('th', 'Thailand', 'Asia'),
  ('es', 'Spain', 'Europe'),
  ('se', 'Sweden', 'Europe'),
  ('ma', 'Morocco', 'Africa'),
  ('iq', 'Iraq', 'Asia'),
  ('py', 'Paraguay', 'South America'),
  ('zw', 'Zimbabwe', 'Africa'),
  ('jp', 'Japan', 'Asia'),
  ('de', 'Germany', 'Europe'),
  ('fi', 'Finland', 'Europe'),
  ('vn', 'Vietnam', 'Asia'),
  ('my', 'Malaysia', 'Asia'),
  ('no', 'Norway', 'Europe'),
  ('pl', 'Poland', 'Europe'),
  ('om', 'Oman', 'Asia'),
  ('it', 'Italy', 'Europe'),
  ('ph', 'the Philippines', 'Asia'),
  ('ec', 'Ecuador', 'South America'),
  ('nz', 'New Zealand', 'Oceania'),
  ('gb', 'the United Kingdom', 'Europe'),
  ('gh', 'Ghana', 'Africa'),
  ('ro', 'Romania', 'Europe'),
  ('la', 'Laos', 'Asia'),
  ('uy', 'Uruguay', 'South America'),
  ('sy', 'Syria', 'Asia'),
  ('kh', 'Cambodia', 'Asia'),
  ('tn', 'Tunisia', 'Africa'),
  ('bd', 'Bangladesh', 'Asia'),
  ('np', 'Nepal', 'Asia'),
  ('gr', 'Greece', 'Europe'),
  ('ni', 'Nicaragua', 'North America'),
  ('kp', 'North Korea', 'Asia'),
  ('mw', 'Malawi', 'Africa'),
  ('cu', 'Cuba', 'North America'),
  ('is', 'Iceland', 'Europe'),
  ('kr', 'South Korea', 'Asia'),
  ('hu', 'Hungary', 'Europe'),
  ('pt', 'Portugal', 'Europe'),
  ('jo', 'Jordan', 'Asia'),
  ('at', 'Austria', 'Europe'),
  ('ae', 'the United Arab Emirates', 'Asia'),
  ('cz', 'Czechia', 'Europe'),
  ('ie', 'Ireland', 'Europe'),
  ('ge', 'Georgia', NULL),
  ('hr', 'Croatia', 'Europe'),
  ('cr', 'Costa Rica', 'North America'),
  ('dk', 'Denmark', 'Europe'),
  ('nl', 'the Netherlands', 'Europe'),
  ('ch', 'Switzerland', 'Europe'),
  ('be', 'Belgium', 'Europe'),
  ('si', 'Slovenia', 'Europe'),
  ('qa', 'Qatar', 'Asia'),
  ('jm', 'Jamaica', 'North America'),
  ('lb', 'Lebanon', 'Asia'),
  ('cy', 'Cyprus', NULL),
  ('lu', 'Luxembourg', 'Europe'),
  ('ad', 'Andorra', 'Europe'),
  ('mt', 'Malta', 'Europe'),
  ('li', 'Liechtenstein', 'Europe'),
  ('sm', 'San Marino', 'Europe'),
  ('mc', 'Monaco', 'Europe'),
  ('va', 'Vatican City', 'Europe');

-- ── Part 2: read-only orphan check ──
-- 2a. Count each group: empty child keys vs populated keys with no parent match.
SELECT
  CASE
    WHEN c.continent IS NULL OR trim(c.continent) = '' THEN '1 empty child key'
    WHEN p.name IS NULL                                THEN '2 populated, no parent match (orphan)'
    ELSE                                                    '3 matched'
  END AS status,
  COUNT(*) AS countries
FROM gumbel_quiz.country c
LEFT JOIN gumbel_quiz.continent p ON p.name = c.continent
GROUP BY 1
ORDER BY 1;

-- 2b. Same orphan count with NOT EXISTS (populated keys only).
SELECT COUNT(*) AS orphaned_references
FROM gumbel_quiz.country c
WHERE c.continent IS NOT NULL AND trim(c.continent) <> ''
  AND NOT EXISTS (SELECT 1 FROM gumbel_quiz.continent p WHERE p.name = c.continent);

-- 2c. Examples of every unmatched row (left as they are, nothing replaced).
SELECT c.id, c.name, c.continent,
       CASE WHEN c.continent IS NULL OR trim(c.continent) = '' THEN 'empty child key' ELSE 'orphan' END AS status
FROM gumbel_quiz.country c
LEFT JOIN gumbel_quiz.continent p ON p.name = c.continent
WHERE p.name IS NULL
ORDER BY status, c.name;
