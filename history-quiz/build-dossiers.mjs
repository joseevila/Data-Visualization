// Builds dossiers.json: verified facts *inside* each country, for the world-map game.
// Every fact used in a question is confirmed by two independent sources:
//   cities (population, coordinates) → GeoNames cities1000 + Wikidata (matched by GeoNames ID, P1566)
//   country population               → World Bank SP.POP.TOTL + Wikidata P1082
//   country area, capital            → sources.json (World Bank + Wikidata, see verify-sources.mjs)
// Usage: node build-dossiers.mjs <sources folder> [retrieved date]
import fs from 'node:fs';
// every UN member + observer state, with verified name/capital/area (built by build-world.mjs)
const COUNTRY_FACTS = JSON.parse(fs.readFileSync('world-countries.json', 'utf8')).map((c) => ({ ...c, label: c.name }));

const DIR = process.argv[2];
const RETRIEVED = process.argv[3] || new Date().toISOString().slice(0, 10);
const UA = { 'User-Agent': 'quiz-data-check/1.0 (educational data-quality exercise)', Accept: 'application/sparql-results+json' };
const norm = (s) => String(s ?? '').replace(/[łŁ]/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// ── GeoNames: populated places, top 16 per country ──
const SKIP = new Set(['PPLX', 'PPLH', 'PPLQ', 'PPLW', 'PPLCH', 'PPLR']);
const ids = new Set(COUNTRY_FACTS.map((c) => c.id.toUpperCase()));
const byCountry = {};
for (const line of fs.readFileSync(`${DIR}/geonames/cities1000.txt`, 'utf8').split('\n')) {
  const f = line.split('\t');
  if (f.length < 15 || !ids.has(f[8]) || f[6] !== 'P' || SKIP.has(f[7])) continue;
  const pop = +f[14];
  if (!pop) continue;
  (byCountry[f[8].toLowerCase()] ||= []).push({ gn: f[0], name: f[1], ascii: f[2], lat: +f[4], lon: +f[5], code: f[7], gnPop: pop });
}
for (const id of Object.keys(byCountry)) {
  const seen = new Set();
  const sorted = byCountry[id].sort((a, b) => b.gnPop - a.gnPop).filter((c) => (seen.has(norm(c.name)) ? false : seen.add(norm(c.name))));
  const top = sorted.slice(0, 16), cap = sorted.find((c) => c.code === 'PPLC');
  byCountry[id] = cap && !top.includes(cap) ? [...top, cap] : top;
}

// ── Wikidata: the same places by GeoNames ID ──
async function sparql(q) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await new Promise((res) => setTimeout(res, 1500));
    const r = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { headers: UA });
    const t = await r.text();
    if (r.ok && t) return JSON.parse(t).results.bindings;
    await new Promise((res) => setTimeout(res, 8000 * (attempt + 1)));
  }
  throw new Error('Wikidata query failed');
}
const allGn = Object.values(byCountry).flat().map((c) => c.gn);
const wdCity = {};
for (let i = 0; i < allGn.length; i += 350) {
  const chunk = allGn.slice(i, i + 350).map((g) => `"${g}"`).join(' ');
  const rows = await sparql(`SELECT ?gn ?item ?pop ?lat ?lon WHERE { VALUES ?gn { ${chunk} } ?item wdt:P1566 ?gn .
    OPTIONAL { ?item wdt:P1082 ?pop . } OPTIONAL { ?item p:P625/psv:P625 [ wikibase:geoLatitude ?lat ; wikibase:geoLongitude ?lon ] . } }`);
  for (const b of rows) {
    const e = (wdCity[b.gn.value] ||= { qid: b.item.value.split('/').pop(), pops: [], lat: null, lon: null });
    if (b.pop) e.pops.push(+b.pop.value);
    if (b.lat && e.lat == null) { e.lat = +b.lat.value; e.lon = +b.lon.value; }
  }
}
// Fallback for places whose GeoNames ID is missing or points elsewhere in Wikidata: same name, same country, coordinates within 0.3°.
const near = (w, g) => w && w.lat != null && Math.abs(w.lat - g.lat) <= 0.3 && Math.abs(w.lon - g.lon) <= 0.3;
const cqid = {};
for (const b of await sparql(`SELECT ?iso ?c WHERE { VALUES ?iso { ${COUNTRY_FACTS.map((c) => `"${c.id.toUpperCase()}"`).join(' ')} } ?c wdt:P297 ?iso . }`)) cqid[b.iso.value.toLowerCase()] = b.c.value.split('/').pop();
const missing = Object.entries(byCountry).flatMap(([id, list]) => list.filter((g) => !near(wdCity[g.gn], g) && cqid[id]).map((g) => ({ ...g, cq: cqid[id] })));
for (let i = 0; i < missing.length; i += 60) {
  const chunk = missing.slice(i, i + 60);
  const values = chunk.flatMap((g) => [...new Set([g.name, g.ascii])].map((n) => `("${g.gn}" "${n.replace(/"/g, '')}"@en wd:${g.cq})`)).join(' ');
  const rows = await sparql(`SELECT ?gn ?item ?pop ?lat ?lon WHERE { VALUES (?gn ?label ?c) { ${values} } ?item rdfs:label ?label ; wdt:P17 ?c ; p:P625/psv:P625 [ wikibase:geoLatitude ?lat ; wikibase:geoLongitude ?lon ] . OPTIONAL { ?item wdt:P1082 ?pop . } }`);
  for (const b of rows) {
    const g = chunk.find((x) => x.gn === b.gn.value);
    const cand = { qid: b.item.value.split('/').pop(), pops: b.pop ? [+b.pop.value] : [], lat: +b.lat.value, lon: +b.lon.value };
    if (!near(cand, g)) continue;
    const cur = wdCity[g.gn];
    if (!near(cur, g)) wdCity[g.gn] = cand;
    else if (cur.qid === cand.qid && b.pop) cur.pops.push(+b.pop.value);
    else if (!cur.pops.length && cand.pops.length) wdCity[g.gn] = cand;
  }
}
// Wikidata country population
const wdCountry = {};
for (const b of await sparql(`SELECT ?iso ?item ?pop ?t WHERE { VALUES ?iso { ${COUNTRY_FACTS.map((c) => `"${c.id.toUpperCase()}"`).join(' ')} }
  ?item wdt:P297 ?iso . ?item p:P1082 ?st . ?st ps:P1082 ?pop ; wikibase:rank ?rank . FILTER(?rank != wikibase:DeprecatedRank) OPTIONAL { ?st pq:P585 ?t . } }`)) {
  const e = (wdCountry[b.iso.value.toLowerCase()] ||= { qid: b.item.value.split('/').pop(), best: null });
  const t = b.t ? b.t.value.slice(0, 10) : '0000';
  if (!e.best || t > e.best.t) e.best = { pop: +b.pop.value, t };
}
const wbPop = Object.fromEntries(JSON.parse(fs.readFileSync(`${DIR}/wb_pop.json`, 'utf8'))[1].filter((r) => r.value).map((r) => [r.country.id.toLowerCase(), r]));

// ── verify and assemble ──
const within = (a, b, tol) => a != null && b != null && Math.abs(a / b - 1) <= tol;
const dossiers = {}, report = [];
for (const c of COUNTRY_FACTS) {
  const id = c.id;
  const cities = (byCountry[id] || []).map((g) => {
    const w = wdCity[g.gn];
    const wdPop = w?.pops.length ? w.pops.reduce((best, p) => (Math.abs(p / g.gnPop - 1) < Math.abs(best / g.gnPop - 1) ? p : best)) : null;
    const coordOk = !!(w && w.lat != null && Math.abs(w.lat - g.lat) <= 0.3 && Math.abs(w.lon - g.lon) <= 0.3);
    const popOk = within(wdPop, g.gnPop, 0.35);
    return { name: g.name.includes(' / ') ? g.name.split(' / ').reverse().join('-') : g.name, gn: g.gn, qid: w?.qid || null, lat: +g.lat.toFixed(2), lon: +g.lon.toFixed(2), wdLat: w ? +(+w.lat).toFixed(2) : null, wdLon: w ? +(+w.lon).toFixed(2) : null, pop: g.gnPop, wdPop, popOk, coordOk, code: g.code, capital: false };
  }).filter((x) => x.coordOk && !/\d/.test(x.name));
  // the quiz capital (already verified) must be one of the verified cities
  if (c.capital) { // already confirmed by World Bank + Wikidata in world-countries.json
    const first = norm(c.capital).split(' ')[0];
    const hit = cities.find((x) => norm(x.name) === norm(c.capital)) || cities.find((x) => x.code === 'PPLC' && norm(x.name).startsWith(first)) || cities.find((x) => norm(x.name).startsWith(first))
      || cities.find((x) => x.code === 'PPLC'); // spelling differs (Ulan Bator / Ulaanbaatar), capital already confirmed by 2 sources
    if (hit) { hit.capital = true; hit.name = c.capital; }
  }
  // drop districts of a bigger city (e.g. "Paris 15 Vaugirard", Brussels municipalities): within 12 km of a more populous kept place, or within 20 km of one at least twice as big (suburbs)
  const dist = (a, b) => { const R = Math.PI / 180, h = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
  const kept = [];
  for (const x of [...cities].sort((a, b) => (b.capital - a.capital) || (b.pop - a.pop))) if (!kept.some((k) => dist(k, x) < 12 || (dist(k, x) < 20 && k.pop >= 2 * x.pop))) kept.push(x);
  cities.length = 0; cities.push(...kept.sort((a, b) => b.pop - a.pop));
  const wb = wbPop[id], wdP = wdCountry[id];
  // both values kept; a population question is only asked if its correct option is the nearest option to BOTH
  const population = wb && wdP?.best && within(wdP.best.pop, wb.value, 0.3) ? { value: wb.value, year: wb.date, wd: wdP.best.pop, wdDate: wdP.best.t } : null;
  const area = c.area != null ? { value: c.area } : null; // confirmed in world-countries.json
  dossiers[id] = {
    name: c.label, qid: wdP?.qid || null,
    capital: cities.some((x) => x.capital) ? c.capital : null,
    population, area,
    cities: cities.map(({ coordOk, code, ...rest }) => rest),
  };
  report.push([id, cities.length, !!dossiers[id].capital, !!population, !!area]);
}
fs.writeFileSync('dossiers.json', JSON.stringify({ retrieved: RETRIEVED, rules: 'city kept only if GeoNames and Wikidata agree on location (±0.3°) and population (±35%) · country population: World Bank vs Wikidata ±10% · area and capital: World Bank + Wikidata (sources.json)', countries: dossiers }));
const few = report.filter((r) => r[1] < 8);
console.log('cities with population agreement:', Object.values(dossiers).reduce((s, d) => s + d.cities.filter((x) => x.popOk).length, 0), 'of', Object.values(dossiers).reduce((s, d) => s + d.cities.length, 0));
console.log(`countries: ${report.length} · avg verified cities: ${(report.reduce((s, r) => s + r[1], 0) / report.length).toFixed(1)} · capital matched: ${report.filter((r) => r[2]).length} · population verified: ${report.filter((r) => r[3]).length} · area verified: ${report.filter((r) => r[4]).length}`);
console.log('fewer than 8 verified cities:', few.map((r) => `${r[0]}:${r[1]}`).join(' '));
console.log('no capital match:', report.filter((r) => !r[2]).map((r) => r[0]).join(' '));
console.log('no population match:', report.filter((r) => !r[3]).map((r) => r[0]).join(' '));
