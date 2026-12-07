import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
const D = JSON.parse(fs.readFileSync('diagnostic-data.json'));
const yr = Object.fromEntries(D.events.map(([id, , y]) => [id, y]));
const db = new DatabaseSync(process.argv[2], { readOnly: true });
const L = {}; let minGap = 1e9, wrong = 0; const content = new Set(); let dup = 0, hist = 0;
const desc = Object.fromEntries(D.events.map(([id, d]) => [id, d.toLowerCase()]));
for (const r of db.prepare("select key,type,difficulty d,question,options,answer from questions where category='history' and type in ('chronology','century')").iterate()) {
  const o = L[r.d] ??= { chrono: 0, last: 0, mentions: 0, modern: 0, close: 0 };
  const p = r.key.split(':'); const ids = p[p.length - 1].split(',');
  o.mentions += ids.length; o.modern += ids.filter((i) => yr[i] >= 1800).length;
  const c = r.question + '|' + JSON.parse(r.options).sort().join('|'); if (content.has(c)) dup++; content.add(c); hist++;
  if (r.type !== 'chronology') continue;
  const last = p[1] === 'last'; const s = ids.map((i) => [yr[i], i]).sort((a, b) => a[0] - b[0]);
  const gap = last ? s[3][0] - s[2][0] : s[1][0] - s[0][0]; minGap = Math.min(minGap, gap);
  o.chrono++; o.last += last; o.close += gap < 50;
  if (JSON.parse(r.options)[r.answer].toLowerCase() !== desc[(last ? s[3] : s[0])[1]]) wrong++;
}
const pc = (a, b) => +(100 * a / b).toFixed(1);
for (const [d, o] of Object.entries(L)) console.log(d, { chrono: o.chrono, last: o.last, lastPct: pc(o.last, o.chrono), modern: o.modern, mentions: o.mentions, modernPct: pc(o.modern, o.mentions), closePct: pc(o.close, o.chrono) });
const t = Object.values(L).reduce((a, o) => [a[0] + o.modern, a[1] + o.mentions], [0, 0]);
console.log({ allModernPct: pc(...t), history: hist, duplicateContent: dup, wrongAnswers: wrong, minGap, total: db.prepare('select count(*) n, count(distinct key) k from questions').get() });
