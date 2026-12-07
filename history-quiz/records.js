// Question records for the explorer. A chronology question is packed into one 32-bit number:
// its 4 events (sorted ids, 0–81), the direction (first / most recently) and the option order.
// Shared by build-records.mjs (which checks every row against the bank) and detail.html.
export const PERMS = (() => { const out = []; const go = (p, rest) => (rest.length ? rest.forEach((x, i) => go([...p, x], rest.filter((_, j) => j !== i))) : out.push(p)); go([], [0, 1, 2, 3]); return out; })();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const yl = (e) => (e.approx ? 'c. ' : '') + (e.year < 0 ? `${-e.year} BC` : `${e.year}`);

export function pack(idx, last, perm) { return (((((idx[0] * 82 + idx[1]) * 82 + idx[2]) * 82 + idx[3]) * 2 + (last ? 1 : 0)) * 24 + perm) >>> 0; }

/** events: array in the same order as records/index.json ids. */
export function unpack(v, events) {
  const perm = v % 24; let r = Math.floor(v / 24);
  const last = r % 2; r = Math.floor(r / 2);
  const idx = [0, 0, 0, 0];
  for (let i = 3; i >= 0; i--) { idx[i] = r % 82; r = Math.floor(r / 82); }
  const items = idx.map((i) => events[i]);            // sorted by id
  const byYear = [...items].sort((a, b) => a.year - b.year);
  const answer = last ? byYear[3] : byYear[0];
  const gap = last ? byYear[3].year - byYear[2].year : byYear[1].year - byYear[0].year;
  return {
    type: 'chronology', items, byYear, answer, gap, last,
    key: `chrono:${last ? 'last' : 'first'}:${items.map((e) => e.id).join(',')}`,
    question: last ? 'Which of these happened most recently?' : 'Which of these happened first?',
    options: PERMS[perm].map((k) => cap(items[k].desc)),
    answerText: cap(answer.desc),
    fact: 'In order: ' + byYear.map((e) => `${cap(e.desc)} (${yl(e)})`).join(' → ') + '.',
  };
}

const ordinal = (n) => n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
export function centuryRecord(event, options) {
  const answerText = `${ordinal(Math.floor((event.year - 1) / 100) + 1)} century`;
  return { type: 'century', items: [event], byYear: [event], gap: null, key: `cent:${event.id}`, question: `Which century saw ${event.desc}?`, options, answerText, fact: `${cap(event.desc)}: ${yl(event)}.` };
}
