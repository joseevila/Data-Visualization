// Extracts every history question that names events into small static files, then checks
// each decoded record against the original row. Run: node build-records.mjs
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { PERMS, pack, unpack, centuryRecord } from './records.js';

const D = JSON.parse(fs.readFileSync('diagnostic-data.json'));
const events = D.events.map(([id, desc, year, tier, approx]) => ({ id, desc, year, tier, approx })).sort((a, b) => (a.id < b.id ? -1 : 1));
const at = Object.fromEntries(events.map((e, i) => [e.id, i]));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const db = new DatabaseSync('nenquiz_questions.db', { readOnly: true });
const out = { 1: [], 2: [], 3: [] }, century = [];
let checked = 0; const bad = [];
for (const r of db.prepare("select key, type, difficulty, question, options, answer, fact from questions where category='history' and type in ('chronology','century') order by key").iterate()) {
  const opts = JSON.parse(r.options);
  let rec;
  if (r.type === 'chronology') {
    const [, dir, ids] = r.key.split(':'); const list = ids.split(',');
    const names = list.map((i) => cap(events[at[i]].desc));
    const perm = PERMS.findIndex((p) => p.every((k, j) => names[k] === opts[j]));
    const v = pack(list.map((i) => at[i]), dir === 'last', perm);
    rec = unpack(v, events); out[r.difficulty].push(v);
  } else {
    const id = r.key.slice(5); rec = centuryRecord(events[at[id]], opts); century.push([id, r.difficulty, opts]);
  }
  checked++;
  const same = rec.key === r.key && rec.question === r.question && rec.answerText === opts[r.answer] && JSON.stringify(rec.options) === r.options && rec.fact === r.fact;
  if (!same) bad.push(r.key);
}
for (const d of [1, 2, 3]) fs.writeFileSync(`records/chrono-${d}.bin`, Buffer.from(Uint32Array.from(out[d]).buffer));
fs.writeFileSync('records/index.json', JSON.stringify({ snapshot: D.snapshot, events: events.map((e) => e.id), century }));
console.log({ checked, mismatches: bad.length, easy: out[1].length, medium: out[2].length, hard: out[3].length, century: century.length }, bad.slice(0, 3));
