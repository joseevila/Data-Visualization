// Builds knowledge.json: history, geography and literature facts per country for the world-map game.
// Nothing is written by hand: a fact is kept only when two independent free sources agree.
//   independence / foundation year → CIA World Factbook + Wikidata (P571 inception)
//   UN admission year              → un.org member states list + Wikidata (P463 UN, start time)
//   form of government             → CIA World Factbook + Wikidata (P122)
//   highest point (+ elevation)    → CIA World Factbook + Wikidata (P610, P2044); other mountains of the country from Wikidata
//   writer ↔ work                  → Wikidata (P50 author, P27 citizenship) + Open Library search
//   Nobel Prize in Literature      → Nobel Prize API + Wikidata (P166, citizenship P27)
// Usage: node build-knowledge.mjs <folder with factbook/all.json, un.html, nobel.json> [retrieved date]
import fs from 'node:fs';
// every UN member + observer state, with verified name/capital/area (built by build-world.mjs)
const COUNTRY_FACTS = JSON.parse(fs.readFileSync('world-countries.json', 'utf8')).map((c) => ({ ...c, label: c.name }));

const DIR = process.argv[2];
const RETRIEVED = process.argv[3] || new Date().toISOString().slice(0, 10);
const UA = { 'User-Agent': 'quiz-data-check/1.0 (educational data-quality exercise)', Accept: 'application/sparql-results+json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s ?? '').replace(/[łŁ]/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
async function sparql(q) {
  for (let attempt = 0; attempt < 4; attempt++) {
    await sleep(1200);
    try {
      const r = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { headers: UA });
      const t = await r.text();
      if (r.ok && t) return JSON.parse(t).results.bindings;
    } catch { /* retry */ }
    await sleep(6000 * (attempt + 1));
  }
  return [];
}
const qid = (uri) => uri.split('/').pop();
// Heavy per-country queries go to QLever (University of Freiburg's free, fast engine over the same Wikidata data).
const QP = 'PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX wikibase: <http://wikiba.se/ontology#> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> ';
async function qlever(q) {
  for (let attempt = 0; attempt < 4; attempt++) {
    await sleep(300);
    try {
      const r = await fetch('https://qlever.cs.uni-freiburg.de/api/wikidata?query=' + encodeURIComponent(QP + q), { headers: UA });
      const t = await r.text();
      if (r.ok && t) return JSON.parse(t).results.bindings;
    } catch { /* retry */ }
    await sleep(3000 * (attempt + 1));
  }
  return [];
}
const year = (v) => (v ? parseInt(v.replace(/^-/, '-'), 10) : null);

// ── sources on disk ──
const FB = JSON.parse(fs.readFileSync(`${DIR}/factbook/all.json`, 'utf8'));
const unHtml = fs.readFileSync(`${DIR}/un.html`, 'utf8');
const UN = {};
for (const m of unHtml.matchAll(/flags-([a-z]{2})[\s\S]{0,200}?Date of Admission:\s*(\d{2})-(\d{2})-(\d{4})/g)) UN[m[1]] = { date: `${m[4]}-${m[3]}-${m[2]}`, year: +m[4] };
const NOBEL = JSON.parse(fs.readFileSync(`${DIR}/nobel.json`, 'utf8')).laureates
  .filter((l) => l.wikidata?.id).map((l) => ({ qid: l.wikidata.id, name: l.knownName?.en || l.fullName?.en, year: +l.nobelPrizes.find((p) => p.category?.en === 'Literature')?.awardYear }));

// ── Wikidata: country-level facts ──
const isoList = COUNTRY_FACTS.map((c) => `"${c.id.toUpperCase()}"`).join(' ');
const country = {};
for (const b of await sparql(`SELECT ?iso ?c ?inc ?hp ?hpLabel ?hpElev ?gov ?govLabel ?unStart WHERE { VALUES ?iso { ${isoList} } ?c wdt:P297 ?iso .
  OPTIONAL { ?c wdt:P571 ?inc . } OPTIONAL { ?c wdt:P610 ?hp . OPTIONAL { ?hp wdt:P2044 ?hpElev . } }
  OPTIONAL { ?c wdt:P122 ?gov . } OPTIONAL { ?c p:P463 ?m . ?m ps:P463 wd:Q1065 . OPTIONAL { ?m pq:P580 ?unStart . } }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`)) {
  const id = b.iso.value.toLowerCase();
  const e = (country[id] ||= { qid: qid(b.c.value), inception: new Set(), hp: new Map(), gov: new Set(), un: new Set() });
  if (b.inc) e.inception.add(year(b.inc.value));
  if (b.hp) e.hp.set(qid(b.hp.value), { name: b.hpLabel?.value, elev: b.hpElev ? Math.round(+b.hpElev.value) : null });
  if (b.govLabel) e.gov.add(b.govLabel.value);
  if (b.unStart) e.un.add(year(b.unStart.value));
}
console.log('wikidata countries:', Object.keys(country).length);

// ── checks ──
// Factbook "Independence": take the leading date and its note, e.g. "12 December 1963 (from the UK)".
function independence(id) {
  const t = FB[id]?.j?.Government?.Independence?.text || '';
  const m = t.match(/^\s*(?:(\d{1,2}) ([A-Z][a-z]+) )?(\d{3,4})(?: ([A-Z][a-z]+ \d{1,2}))?\s*(?:\(([^)]{3,120})\))?/);
  if (!m || /no official/i.test(t)) return null;
  const y = +m[3];
  const note = (m[5] || '').replace(/<[^>]+>/g, '').trim();
  const wd = country[id]?.inception || new Set();
  if (!wd.has(y)) return { status: 'disagree', fb: y, wd: [...wd] };
  return { year: y, note, from: (note.match(/^from (.+)$/i) || [])[1] || null, fbText: t.slice(0, 160) };
}
// Form of government in 6 classes; both sources must give the same class.
const GOV = ['absolute monarchy', 'constitutional monarchy', 'presidential republic', 'semi-presidential republic', 'parliamentary republic', 'one-party state'];
function govClass(texts) {
  const t = texts.map(norm).join(' | ');
  if (/communist|one party|single party|marxist/.test(t)) return 'one-party state';
  if (/absolute monarchy/.test(t)) return 'absolute monarchy';
  if (/monarch/.test(t)) return 'constitutional monarchy';
  if (/semi presidential/.test(t)) return 'semi-presidential republic';
  if (/parliamentary/.test(t)) return 'parliamentary republic';
  if (/presidential/.test(t)) return 'presidential republic';
  return null;
}
function government(id) {
  const fb = FB[id]?.j?.Government?.['Government type']?.text || '';
  const a = govClass([fb]), b = govClass([...(country[id]?.gov || [])]);
  return a && a === b ? { value: a, fb, wd: [...country[id].gov] } : null;
}
function unAdmission(id) {
  const u = UN[id], w = country[id]?.un || new Set();
  return u && w.has(u.year) ? { year: u.year, date: u.date } : null;
}
function highestPoint(id) {
  const t = (FB[id]?.j?.Geography?.Elevation?.['highest point']?.text || '').replace(/<[^>]+>/g, '');
  const m = t.match(/^(.+?)\s+([\d,]+)\s*m?\b/);
  if (!m) return null;
  const fbName = m[1].trim(), fbElev = +m[2].replace(/,/g, '');
  for (const [q, v] of country[id]?.hp || []) {
    if (!v.name) continue;
    const sameName = norm(v.name).split(' ').some((w) => w.length > 3 && norm(fbName).includes(w));
    if (sameName && (v.elev == null || Math.abs(v.elev - fbElev) <= Math.max(30, fbElev * 0.01))) return { name: v.name, qid: q, elev: fbElev, wdElev: v.elev };
  }
  return null;
}

// ── per country: mountains (distractors) and writers ──
const OCC = 'wd:Q6625963 wd:Q49757 wd:Q214917 wd:Q15949613 wd:Q4853732'; // novelist, poet, playwright, short story writer, children's writer (literary authors only)
const WORK = 'wd:Q7725634 wd:Q8261 wd:Q5185279 wd:Q25379 wd:Q49084 wd:Q1279564 wd:Q12106333 wd:Q149537 wd:Q37484'; // literary work, novel, poem, play, short story, story collection, poetry collection, novella, epic poem
const out = {};
let n = 0;
for (const c of COUNTRY_FACTS) {
  const id = c.id, cq = country[id]?.qid;
  n++;
  if (!cq) continue;
  const hp = highestPoint(id);
  let mountains = [];
  if (hp) {
    // separate, notable mountains only: mountain/volcano items with Wikipedia articles, at least 150 m lower than the top
    const rows = await qlever(`SELECT ?m (SAMPLE(?mn) AS ?mLabel) ?e ?sl WHERE { ?m wdt:P17 wd:${cq} ; wdt:P31 ?t ; wdt:P2044 ?e ; wikibase:sitelinks ?sl . VALUES ?t { wd:Q8502 wd:Q8072 }
      FILTER(?e < ${hp.elev - 150} && ?sl >= 3) ?m rdfs:label ?mn FILTER(LANG(?mn) = 'en') } GROUP BY ?m ?e ?sl ORDER BY DESC(?e) LIMIT 20`);
    const tri = (x) => { const t = norm(x).replace(/ /g, ''); return new Set(Array.from({ length: Math.max(t.length - 2, 1) }, (_, i) => t.slice(i, i + 3))); };
    const similar = (a, b) => { const A = tri(a), B = tri(b); const inter = [...A].filter((x) => B.has(x)).length; return inter / Math.min(A.size, B.size) >= 0.5; };
    const keptNames = [hp.name];
    const seen = new Set([norm(hp.name)]);
    mountains = rows.map((b) => ({ name: b.mLabel.value, qid: qid(b.m.value), elev: Math.round(+b.e.value) }))
      .filter((m) => !/^Q\d+$/.test(m.name) && !seen.has(norm(m.name)) && seen.add(norm(m.name)))
      .filter((m) => (keptNames.some((k) => similar(k, m.name)) ? false : keptNames.push(m.name))).slice(0, 6);
  }
  // "from <country>": citizen (P27) AND born there (P19 → P17), so e.g. James Joyce is not counted as French.
  const wrows = await qlever(`SELECT ?p ?pl (SAMPLE(?pn) AS ?pLabel) ?w ?wl (SAMPLE(?wn) AS ?wLabel) WHERE {
      ?p wdt:P27 wd:${cq} ; wdt:P19 ?bp ; wdt:P106 ?occ ; wikibase:sitelinks ?pl . ?bp wdt:P17 wd:${cq} . VALUES ?occ { ${OCC} } FILTER(?pl >= 25)
      ?w wdt:P50 ?p ; wdt:P31 ?wt ; wikibase:sitelinks ?wl . VALUES ?wt { ${WORK} } FILTER(?wl >= 8)
      ?p rdfs:label ?pn FILTER(LANG(?pn) = 'en') ?w rdfs:label ?wn FILTER(LANG(?wn) = 'en') } GROUP BY ?p ?pl ?w ?wl ORDER BY DESC(?wl) LIMIT 60`);
  const works = [], writers = new Map();
  for (const b of wrows) {
    const author = b.pLabel.value, title = b.wLabel.value;
    if (/^Q\d+$/.test(author) || /^Q\d+$/.test(title)) continue;
    writers.set(qid(b.p.value), { name: author, qid: qid(b.p.value), links: +b.pl.value });
    if (!works.some((w) => w.qid === qid(b.w.value)) && works.filter((w) => w.authorQid === qid(b.p.value)).length < 2)
      works.push({ title, qid: qid(b.w.value), author, authorQid: qid(b.p.value), links: +b.wl.value });
  }
  const nobel = NOBEL.filter((l) => wrows.some((b) => qid(b.p.value) === l.qid) || false);
  out[id] = {
    qid: cq,
    factbook: `https://github.com/factbook/factbook.json/blob/master/${FB[id].path}`,
    independence: independence(id),
    un: unAdmission(id),
    government: government(id),
    highest: hp ? { ...hp, others: mountains } : null,
    writers: [...writers.values()].sort((a, b) => b.links - a.links).slice(0, 12),
    works: works.slice(0, 14),
    nobel,
  };
  if (n % 10 === 0) console.log(`… ${n} countries`);
}

// ── Nobel: laureates by citizenship (Wikidata P27) + year from the Nobel API, checked against Wikidata P166 ──
const lq = NOBEL.map((l) => `wd:${l.qid}`).join(' ');
const nobelWd = {};
for (const b of await sparql(`SELECT ?p ?iso ?t WHERE { VALUES ?p { ${lq} } ?p wdt:P27 ?c . ?c wdt:P297 ?iso . ?p wdt:P19 ?bp . ?bp wdt:P17 ?c .
    OPTIONAL { ?p p:P166 ?s . ?s ps:P166 wd:Q37922 . OPTIONAL { ?s pq:P585 ?t . } } }`)) {
  const e = (nobelWd[qid(b.p.value)] ||= { isos: new Set(), years: new Set() });
  e.isos.add(b.iso.value.toLowerCase());
  if (b.t) e.years.add(year(b.t.value));
}
for (const [id, k] of Object.entries(out)) {
  k.nobel = NOBEL.filter((l) => nobelWd[l.qid]?.isos.has(id) && nobelWd[l.qid].years.has(l.year)).map((l) => ({ name: l.name, qid: l.qid, year: l.year }));
}

// ── Open Library: confirm each writer ↔ work pair ──
async function openLibrary(title, author) {
  const u = `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}&author=${encodeURIComponent(author)}&limit=3&fields=key,title,author_name`;
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': UA['User-Agent'] } });
      if (r.ok) {
        const j = await r.json();
        const sur = norm(author).split(' ').filter((w) => w.length > 2);
        const hit = (j.docs || []).find((d) => (d.author_name || []).some((n) => sur.some((s) => norm(n).includes(s))));
        return hit ? `https://openlibrary.org${hit.key}` : null;
      }
    } catch { /* retry */ }
    await sleep(2000);
  }
  return null;
}
let checked = 0;
for (const k of Object.values(out)) {
  const kept = [];
  for (const w of k.works) {
    if (kept.length >= 8) break;
    await sleep(250);
    const ol = await openLibrary(w.title, w.author);
    checked++;
    if (ol) kept.push({ ...w, openLibrary: ol });
  }
  k.works = kept;
}
console.log('open library checks:', checked);

fs.writeFileSync('knowledge.json', JSON.stringify({ retrieved: RETRIEVED, sources: 'CIA World Factbook (factbook.json), Wikidata, un.org member states, Nobel Prize API, Open Library', countries: out }));
const s = Object.values(out);
console.log({
  countries: s.length,
  independence: s.filter((k) => k.independence?.year).length,
  independenceDisagree: s.filter((k) => k.independence?.status === 'disagree').length,
  un: s.filter((k) => k.un).length,
  government: s.filter((k) => k.government).length,
  highest: s.filter((k) => k.highest).length,
  highestWith3Others: s.filter((k) => k.highest?.others.length >= 3).length,
  worksVerified: s.reduce((t, k) => t + k.works.length, 0),
  countriesWith4Works: s.filter((k) => new Set(k.works.map((w) => w.authorQid)).size >= 4).length,
  nobel: s.reduce((t, k) => t + k.nobel.length, 0),
});
