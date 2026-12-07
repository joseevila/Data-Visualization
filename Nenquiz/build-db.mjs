// Builds nenquiz_questions.db: exactly 1,000,000 unique history & geography
// questions in SQLite, from the same engine the game uses (questions.js).
// Run:  node build-db.mjs            (≈1–2 min, no API calls, $0)
// Pick random questions later with:
//   SELECT * FROM questions WHERE difficulty = 2 AND rand >= abs(random()) / 9.3e18
//   ORDER BY rand LIMIT 10;

import { DatabaseSync } from 'node:sqlite';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GENERATORS, CURATED_ALL, finish, makeRng } from './questions.js';

const TOTAL = 1_000_000;
const FILE = fileURLToPath(new URL('./nenquiz_questions.db', import.meta.url));
const rng = makeRng(20261129); // fixed seed → same database every run
const rows = new Map();        // key → question

// 1) Every single-fact question (capitals, currencies, continents, centuries) and every curated one.
const { chrono, area, latitude, ...facts } = GENERATORS;
for (const fn of Object.values(facts)) {
  for (const d of [1, 2, 3]) for (let i = 0; i < 4000; i++) {
    const q = fn(rng, d);
    if (q && !rows.has(q.key)) rows.set(q.key, q);
  }
}
for (const c of CURATED_ALL) {
  const q = finish(`cur8:${c.id}`, c.cat, 'curated', c.difficulty, c.q, c.right, c.wrong, c.fact, rng);
  rows.set(q.key, q);
}
const factCount = rows.size;

// 2) Fill the rest with comparison questions, aiming for a third per difficulty.
const plan = [[chrono, 0.4], [area, 0.3], [latitude, 0.3]];
let left = TOTAL - factCount;
plan.forEach(([fn, share], i) => {
  const target = i === plan.length - 1 ? left : Math.round((TOTAL - factCount) * share);
  const perLevel = Math.ceil(target / 3);
  const got = { 1: 0, 2: 0, 3: 0 };
  let added = 0, tries = 0;
  // Phase A: balanced buckets. Phase B (if a bucket runs dry): take any difficulty.
  while (added < target && tries < target * 60) {
    tries++;
    const want = 1 + (tries % 3);
    const q = fn(rng, want);
    if (!q || rows.has(q.key)) continue;
    const balanced = tries < target * 20;
    if (balanced && got[q.difficulty] >= perLevel) continue;
    rows.set(q.key, q); got[q.difficulty]++; added++;
  }
  if (added < target) throw new Error(`${fn.name}: only ${added}/${target} unique questions`);
  left -= added;
  console.log(`${fn.name.padEnd(9)} ${added.toLocaleString()}  (easy ${got[1]}, medium ${got[2]}, hard ${got[3]})`);
});

// 3) Write SQLite.
rmSync(FILE, { force: true });
const db = new DatabaseSync(FILE);
db.exec(`
  PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
  CREATE TABLE questions (
    id         INTEGER PRIMARY KEY,
    key        TEXT NOT NULL UNIQUE,   -- template + items, guarantees no duplicates
    category   TEXT NOT NULL,          -- history | geography
    type       TEXT NOT NULL,          -- chronology | century | area | latitude | capital | currency | continent | curated
    difficulty INTEGER NOT NULL,       -- 1 easy · 2 medium · 3 hard
    question   TEXT NOT NULL,
    options    TEXT NOT NULL,          -- JSON array of 4 strings
    answer     INTEGER NOT NULL,       -- index 0–3 of the correct option
    fact       TEXT NOT NULL,          -- shown after answering
    rand       REAL NOT NULL           -- random 0–1, for fast random sampling
  );`);
const insert = db.prepare('INSERT INTO questions (key, category, type, difficulty, question, options, answer, fact, rand) VALUES (?,?,?,?,?,?,?,?,?)');
db.exec('BEGIN');
for (const q of rows.values()) insert.run(q.key, q.cat, q.type, q.difficulty, q.q, JSON.stringify(q.opts), q.a, q.fact, rng());
db.exec('COMMIT');
db.exec('CREATE INDEX questions_pick ON questions (category, difficulty, rand); CREATE INDEX questions_level ON questions (difficulty, rand);');

const n = db.prepare('SELECT COUNT(*) AS n FROM questions').get().n;
console.log(`\nfacts + curated ${factCount.toLocaleString()} · total ${n.toLocaleString()} → ${FILE}`);
for (const r of db.prepare('SELECT category, difficulty, COUNT(*) AS n FROM questions GROUP BY 1, 2').all()) {
  console.log(`  ${r.category.padEnd(9)} level ${r.difficulty}: ${r.n.toLocaleString()}`);
}
db.close();
