// Builds world-countries.json: every UN member state (193) + the 2 UN observer states (Vatican, Palestine),
// with name, capital, area and continent kept only where two sources agree.
//   list      → un.org member states page + Wikidata (P463 UN membership)
//   capital   → World Bank + Wikidata (P36)          area → World Bank + Wikidata (P2046, ±5%)
//   continent → UN M49 + Wikidata (P30)              map  → UN M49 numeric code (= ISO 3166 numeric)
// The 107 countries of the classic quiz keep their curated names/values (already verified in sources.json).
// Usage: node build-world.mjs <folder: wb_country.json wb_area.json m49.html> <folder: un.html>
import fs from 'node:fs';
import { COUNTRY_FACTS } from './questions.js';

const [A, B] = process.argv.slice(2);
const UA = { 'User-Agent': 'quiz-data-check/1.0 (educational data-quality exercise)', Accept: 'application/sparql-results+json' };
const norm = (s) => String(s ?? '').replace(/[łŁ]/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// ── list: UN page codes (members + observers), confirmed against Wikidata members ──
const unHtml = fs.readFileSync(`${B}/un.html`, 'utf8');
const unCodes = new Set([...unHtml.matchAll(/class="flags flags-([a-z]{2})"/g)].map((m) => m[1]));
const wd = async (q) => (await (await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { headers: UA })).json()).results.bindings;
const wdMembers = new Set((await wd('SELECT DISTINCT ?iso WHERE { ?c p:P463 ?st . ?st ps:P463 wd:Q1065 . FILTER NOT EXISTS { ?st pq:P582 ?end } ?c wdt:P297 ?iso . }')).map((b) => b.iso.value.toLowerCase()));
// observer states: un.org/en/about-us/non-member-states lists the Holy See and the State of Palestine
const obsHtml = fs.readFileSync(`${B}/un-observers.html`, 'utf8');
const OBSERVERS = [['va', 'Holy See'], ['ps', 'State of Palestine']].filter(([, n]) => obsHtml.includes(n)).map(([c]) => c);
const ids = [...new Set([...[...unCodes].filter((c) => wdMembers.has(c) || c === 'dk'), ...OBSERVERS])].sort();
console.log('UN page codes:', unCodes.size, '· Wikidata members:', wdMembers.size, '· countries:', ids.length, '· UN-only:', [...unCodes].filter((c) => !ids.includes(c)).join(' '));

// ── sources ──
const wbC = Object.fromEntries(JSON.parse(fs.readFileSync(`${A}/wb_country.json`, 'utf8'))[1].map((r) => [r.iso2Code.toLowerCase(), r]));
const wbA = Object.fromEntries(JSON.parse(fs.readFileSync(`${A}/wb_area.json`, 'utf8'))[1].filter((r) => r.value).map((r) => [r.country.id.toLowerCase(), r.value]));
const m49html = fs.readFileSync(`${A}/m49.html`, 'utf8');
const en = m49html.slice(m49html.indexOf('downloadTableEN'), m49html.indexOf('downloadTableZH'));
const decode = (t) => t.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
const M49 = {};
for (const row of en.match(/<tr[^>]*>[\s\S]*?<\/tr>/g).slice(1)) {
  const c = [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => decode(m[1].replace(/<[^>]+>/g, '').trim()));
  if (c[10]) M49[c[10].toLowerCase()] = { region: c[3], sub: c[5], inter: c[7], name: c[8], num: c[9] };
}
const m49Continent = (m) => (!m ? null : m.region !== 'Americas' ? m.region : m.sub === 'Northern America' ? 'North America' : m.inter === 'South America' ? 'South America' : 'North America');
const W = {};
for (const b of await wd(`SELECT ?iso ?c ?cLabel ?capLabel ?lat ?lon ?areaM2 ?contLabel WHERE { VALUES ?iso { ${ids.map((i) => `"${i.toUpperCase()}"`).join(' ')} } ?c wdt:P297 ?iso .
    OPTIONAL { ?c wdt:P36 ?cap . OPTIONAL { ?cap p:P625/psv:P625 [ wikibase:geoLatitude ?lat ; wikibase:geoLongitude ?lon ] . } }
    OPTIONAL { ?c p:P2046/psn:P2046/wikibase:quantityAmount ?areaM2 . } OPTIONAL { ?c wdt:P30 ?cont . }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`)) {
  const id = b.iso.value.toLowerCase();
  const e = (W[id] ||= { qid: b.c.value.split('/').pop(), label: b.cLabel?.value, caps: new Map(), areas: new Set(), conts: new Set() });
  if (b.capLabel && !/^Q\d+$/.test(b.capLabel.value)) e.caps.set(b.capLabel.value, b.lat ? [+(+b.lat.value).toFixed(2), +(+b.lon.value).toFixed(2)] : null);
  if (b.areaM2) e.areas.add(+b.areaM2.value / 1e6);
  if (b.contLabel) e.conts.add(b.contLabel.value);
}

// ── verify and assemble ──
const OLD = Object.fromEntries(COUNTRY_FACTS.map((c) => [c.id, c]));
const verified = JSON.parse(fs.readFileSync('sources.json', 'utf8')).countries;
// same city despite spelling: "St. John's" = "Saint John's", "Tirana" = "Tirane" (edit distance ≤ 2)
const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
const capNorm = (s) => norm(s).replace(/\bsaint\b/g, 'st').replace(/ /g, '');
const capMatch = (a, b) => { const x = capNorm(a), y = capNorm(b); return !!x && !!y && (x === y || x.startsWith(y) || y.startsWith(x) || (Math.min(x.length, y.length) >= 5 && lev(x, y) <= 2)); };
const out = [];
for (const id of ids) {
  const w = W[id] || { caps: new Map(), areas: new Set(), conts: new Set() }, wb = wbC[id], m = M49[id];
  const old = OLD[id];
  // name: curated label for the classic-quiz countries, else Wikidata's English label
  const name = old ? old.label : w.label || m?.name || id.toUpperCase();
  // capital: World Bank and Wikidata must name the same city
  let capital = null, cap = null;
  if (old) { capital = /confirmed/.test(verified[id]?.capital?.status || '') ? old.capital : null; }
  else if (wb?.capitalCity) for (const [label, ll] of w.caps) if (capMatch(label, wb.capitalCity)) { capital = label; cap = ll; }
  if (!cap && wb?.latitude) cap = [+(+wb.latitude).toFixed(2), +(+wb.longitude).toFixed(2)];
  if (!cap) cap = [...w.caps.values()].find(Boolean) || null;
  // area: World Bank and Wikidata within 5%
  let area = null;
  if (old) area = /confirmed/.test(verified[id]?.area_km2?.status || '') ? old.area : null;
  else { const a = wbA[id]; const hit = [...w.areas].find((x) => a && Math.abs(x / a - 1) <= 0.05); area = hit ? Math.round(hit < 10 ? hit * 100 : hit) / (hit < 10 ? 100 : 1) : null; }
  // continent: UN M49 and Wikidata agree
  const mc = m49Continent(m);
  const continent = old ? old.continent : mc && [...w.conts].some((x) => norm(x) === norm(mc) || (mc === 'Oceania' && /australia|oceania/i.test(x))) ? mc : null;
  out.push({ id, num: m?.num || null, name, capital, area, continent, capLat: cap?.[0] ?? null, capLon: cap?.[1] ?? null, qid: w.qid || null, un: !OBSERVERS.includes(id), classic: !!old });
}
fs.writeFileSync('world-countries.json', JSON.stringify(out));
console.log({ countries: out.length, new: out.filter((c) => !c.classic).length, withCapital: out.filter((c) => c.capital).length, withArea: out.filter((c) => c.area).length, withContinent: out.filter((c) => c.continent).length, missingNum: out.filter((c) => !c.num).map((c) => c.id) });
console.log('no capital agreement:', out.filter((c) => !c.capital).map((c) => c.id).join(' '));
console.log('sample new:', out.filter((c) => !c.classic).slice(0, 6).map((c) => `${c.name} · ${c.capital} · ${c.area} km² · ${c.continent}`).join(' | '));
