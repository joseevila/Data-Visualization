import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
const src = fs.readFileSync(process.argv[2] + '/questions.js', 'utf8');
const m = src.match(/const E = \[([\s\S]*?)\]\.map/);
const E = eval('[' + m[1] + ']');
const d = new DatabaseSync(process.argv[2] + '/nenquiz_questions.db', { readOnly: true });
const types = d.prepare('select category, type, difficulty, count(*) n from questions group by 1,2,3 order by 1,2,3').all();
const ment = new Map();
for (const r of d.prepare("select type, key, difficulty from questions where type in ('chronology','century')").iterate()) {
  const ids = r.type === 'chronology' ? r.key.split(':')[2].split(',') : [r.key.split(':')[1]];
  for (const id of ids) { const k = r.type + '|' + id + '|' + r.difficulty; ment.set(k, (ment.get(k) || 0) + 1); }
}
const q = s => s === null ? 'NULL' : "'" + String(s).replace(/'/g, "''") + "'";
let sql = '';
sql += 'INSERT INTO gumbel_quiz.event (id, description, year, tier, approx) VALUES\n' + E.map(e => `(${q(e[0])},${q(e[1])},${e[2]},${e[3]},${e[4] ? 'true' : 'false'})`).join(',\n') + ';\n';
sql += 'INSERT INTO gumbel_quiz.question_type_count (category, type, difficulty, questions) VALUES\n' + types.map(t => `(${q(t.category)},${q(t.type)},${t.difficulty},${t.n})`).join(',\n') + ';\n';
sql += 'INSERT INTO gumbel_quiz.question_event_mention (question_type, event_id, difficulty, mentions) VALUES\n' + [...ment].map(([k, n]) => { const [t, id, df] = k.split('|'); return `(${q(t)},${q(id)},${df},${n})`; }).join(',\n') + ';\n';
fs.writeFileSync(process.argv[3], sql);
const unknown = [...ment.keys()].map(k => k.split('|')[1]).filter(id => !E.some(e => e[0] === id));
console.log({ events: E.length, typeRows: types.length, mentionRows: ment.size, total: types.reduce((a, t) => a + t.n, 0), unknownEventIds: [...new Set(unknown)], mentionsSum: [...ment.values()].reduce((a, b) => a + b, 0) });
