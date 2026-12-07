// Cross-checks every country fact in questions.js against two independent sources per fact.
//   capital, capital latitude, area → World Bank API + Wikidata
//   currency                        → Wikidata + ISO 4217 (SIX)
//   continent                       → Wikidata + UN M49
// Usage: node verify-sources.mjs <folder with wb_country.json wb_area.json wikidata.json iso4217.xml m49.html>
// Writes: sources.json (for the game; loaded into Supabase as gumbel_quiz_silver.fact_verification).
import fs from 'node:fs';
import { COUNTRY_FACTS } from './questions.js';

const DIR = process.argv[2];
const RETRIEVED = process.argv[3] || new Date().toISOString().slice(0, 10);
const read = (f) => fs.readFileSync(`${DIR}/${f}`, 'utf8');
const norm = (s) => String(s ?? '').replace(/[łŁ]/g, 'l').replace(/[đĐ]/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const squash = (s) => norm(s).replace(/ /g, '');

// ── load sources ──
const wbCountry = Object.fromEntries(JSON.parse(read('wb_country.json'))[1].map((r) => [r.iso2Code.toLowerCase(), r]));
const wbArea = Object.fromEntries(JSON.parse(read('wb_area.json'))[1].filter((r) => r.value != null).map((r) => [r.country.id.toLowerCase(), r]));
const wd = {};
for (const b of JSON.parse(read('wikidata.json')).results.bindings) {
  const id = b.iso.value.toLowerCase();
  const e = (wd[id] ||= { qid: b.country.value.split('/').pop(), capitals: new Set(), capLats: new Set(), areas: new Set(), currencies: new Set(), continents: new Set() });
  if (b.capitalLabel && !/^Q\d+$/.test(b.capitalLabel.value)) e.capitals.add(b.capitalLabel.value);
  if (b.capLat) e.capLats.add(+(+b.capLat.value).toFixed(2));
  if (b.areaM2) { const km2 = +b.areaM2.value / 1e6; e.areas.add(km2 < 10 ? +km2.toFixed(2) : Math.round(km2)); }
  if (b.currencyLabel) e.currencies.add(b.currencyLabel.value);
  if (b.continentLabel) e.continents.add(b.continentLabel.value);
}
// UN M49 (English table)
const m49html = read('m49.html');
const en = m49html.slice(m49html.indexOf('downloadTableEN'), m49html.indexOf('downloadTableZH'));
const decode = (t) => t.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&').replace(/&apos;|&rsquo;/g, "'");
const m49 = {};
for (const row of en.match(/<tr[^>]*>[\s\S]*?<\/tr>/g).slice(1)) {
  const c = [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => decode(m[1].replace(/<[^>]+>/g, '').trim()));
  if (c[10]) m49[c[10].toLowerCase()] = { region: c[3], subregion: c[5], intermediate: c[7], name: c[8] };
}
const m49Continent = (m) => {
  if (!m) return null;
  if (m.region !== 'Americas') return m.region;
  if (m.subregion === 'Northern America') return 'North America';
  return m.intermediate === 'South America' ? 'South America' : 'North America';
};
// ISO 4217 (SIX): country names → match to M49 names by token set
const STOP = new Set(['the', 'of', 'and']);
const tokens = (s) => new Set(norm(s).split(' ').filter((t) => t && !STOP.has(t)));
const sameSet = (a, b) => a.size === b.size && [...a].every((t) => b.has(t));
const iso = [...read('iso4217.xml').matchAll(/<CcyNtry>([\s\S]*?)<\/CcyNtry>/g)].map((m) => ({
  country: (m[1].match(/<CtryNm>([\s\S]*?)<\/CtryNm>/) || [])[1], name: (m[1].match(/<CcyNm[^>]*>([\s\S]*?)<\/CcyNm>/) || [])[1], code: (m[1].match(/<Ccy>([\s\S]*?)<\/Ccy>/) || [])[1],
}));
const ISO_NAME_FIX = { nl: 'NETHERLANDS (THE)', tr: 'TÜRKİYE' };
function isoCurrencies(id) {
  const target = ISO_NAME_FIX[id] ? tokens(ISO_NAME_FIX[id]) : tokens(m49[id]?.name || '');
  const hits = iso.filter((e) => e.name && e.country && sameSet(tokens(e.country), target));
  return [...new Map(hits.map((h) => [h.code, h])).values()];
}

// ── matching rules ──
const CAP_ALIAS = { kyiv: ['kiev'], naypyidaw: ['nay pyi taw', 'naypyitaw', 'nay pyi daw'], 'sana a': ['sanaa'], 'n djamena': ['ndjamena'], 'washington d c': ['washington'], bern: ['berne'], 'mexico city': ['mexico'], 'abu dhabi': ['abu zabi'], 'astana': ['nur sultan'] };
function capitalMatch(ours, theirs) {
  const a = norm(ours), b = norm(theirs);
  if (!a || !b) return false;
  const variants = [a, ...(CAP_ALIAS[a] || [])];
  return variants.some((v) => squash(v) === squash(b) || b.split(' ').includes(v) || b.startsWith(v + ' ') || v.startsWith(b + ' '));
}
const CUR_ALIAS = { birr: ['bir'], togrog: ['tugrik'], riyal: ['rial'], rial: ['riyal'], cordoba: ['cordoba oro'], dong: ['dong'], yuan: ['renminbi'], krone: ['krone'], krona: ['krona'] };
function currencyMatch(ours, theirs) {
  const a = norm(ours), t = norm(theirs).split(' ');
  return [a, ...(CUR_ALIAS[a] || [])].some((v) => t.includes(v) || norm(theirs).includes(v));
}
const within = (a, b, tol) => a != null && b != null && Math.abs(a / b - 1) <= tol;

// ── verify ──
const SRC = {
  wb: { label: 'World Bank', url: (id) => `https://api.worldbank.org/v2/country/${id}?format=json`, areaUrl: (id) => `https://api.worldbank.org/v2/country/${id}/indicator/AG.SRF.TOTL.K2?format=json&mrnev=1` },
  wd: { label: 'Wikidata', url: (id) => `https://www.wikidata.org/wiki/${wd[id]?.qid || ''}` },
  iso: { label: 'ISO 4217 (SIX)', url: () => 'https://www.six-group.com/en/products-services/financial-information/data-standards.html' },
  m49: { label: 'UN M49', url: () => 'https://unstats.un.org/unsd/methodology/m49/overview/' },
};
const out = {}, rawRows = [], silverRows = [];
// Documented scope differences: the quiz value deliberately measures something narrower than the sources.
const SCOPE_NOTES = { 'fr:area_km2': 'Quiz uses metropolitan France only; both sources include overseas regions, so the numbers are not comparable. Shown as "France (metropolitan)" in questions.' };
const statusOf = (ours, checks, key) => {
  if (ours == null) return 'not in quiz data';
  if (SCOPE_NOTES[key]) return 'scope differs (documented)';
  const withValue = checks.filter((c) => c.value != null && c.value !== '');
  const agree = withValue.filter((c) => c.agree).length;
  if (!withValue.length) return 'no source value';
  if (agree === 2) return 'confirmed by 2 sources';
  if (agree === 1) return withValue.length === 2 ? 'confirmed by 1 of 2 sources' : 'confirmed by 1 source (other has no value)';
  return 'conflict';
};
for (const c of COUNTRY_FACTS) {
  const id = c.id, w = wbCountry[id], wa = wbArea[id], d = wd[id] || { capitals: new Set(), capLats: new Set(), areas: new Set(), currencies: new Set(), continents: new Set() };
  const isoC = isoCurrencies(id), m = m49[id];
  const facts = {
    capital: {
      ours: c.capital,
      checks: [
        { src: 'wb', value: w?.capitalCity || null, agree: !!(w?.capitalCity && capitalMatch(c.capital, w.capitalCity)), url: SRC.wb.url(id) },
        { src: 'wd', value: [...d.capitals].join(' / ') || null, agree: [...d.capitals].some((x) => capitalMatch(c.capital, x)), url: SRC.wd.url(id) },
      ],
    },
    capital_latitude: {
      ours: c.capital ? c.lat : null,
      checks: [
        { src: 'wb', value: w?.latitude ? +(+w.latitude).toFixed(2) : null, agree: !!(c.lat != null && w?.latitude && Math.abs(c.lat - +w.latitude) <= 1), url: SRC.wb.url(id) },
        { src: 'wd', value: [...d.capLats].join(' / ') || null, agree: c.lat != null && [...d.capLats].some((x) => Math.abs(c.lat - x) <= 1), url: SRC.wd.url(id) },
      ],
    },
    area_km2: {
      ours: c.area,
      checks: [
        { src: 'wb', value: wa ? Math.round(wa.value) : null, year: wa?.date, agree: !!(wa && within(c.area, wa.value, 0.05)), url: SRC.wb.areaUrl(id) },
        { src: 'wd', value: [...d.areas].join(' / ') || null, agree: [...d.areas].some((x) => within(c.area, x, 0.05)), url: SRC.wd.url(id) },
      ],
    },
    currency: {
      ours: c.currency,
      checks: [
        { src: 'wd', value: [...d.currencies].join(' / ') || null, agree: !!c.currency && [...d.currencies].some((x) => currencyMatch(c.currency, x)), url: SRC.wd.url(id) },
        { src: 'iso', value: isoC.map((x) => `${x.name} (${x.code})`).join(' / ') || null, agree: !!c.currency && isoC.some((x) => currencyMatch(c.currency, x.name)), url: SRC.iso.url(id) },
      ],
    },
    continent: {
      ours: c.continent,
      checks: [
        { src: 'wd', value: [...d.continents].join(' / ') || null, agree: !!c.continent && [...d.continents].some((x) => norm(x) === norm(c.continent) || (c.continent === 'Oceania' && /australia|oceania/i.test(x))), url: SRC.wd.url(id) },
        { src: 'm49', value: m49Continent(m), agree: !!c.continent && m49Continent(m) === c.continent, url: SRC.m49.url(id) },
      ],
    },
  };
  out[id] = {};
  for (const [fact, f] of Object.entries(facts)) {
    const status = statusOf(f.ours, f.checks, `${id}:${fact}`);
    out[id][fact] = { status, ...(SCOPE_NOTES[`${id}:${fact}`] ? { note: SCOPE_NOTES[`${id}:${fact}`] } : {}), sources: f.checks.map((k) => ({ source: SRC[k.src].label, value: k.value, agree: k.agree, url: k.url, ...(k.year ? { year: k.year } : {}) })) };
    for (const k of f.checks) rawRows.push([id, fact, SRC[k.src].label, k.value == null ? null : String(k.value), k.url, k.year || null]);
    silverRows.push([id, fact, f.ours == null ? null : String(f.ours), status, f.checks.filter((k) => k.agree).length, f.checks.filter((k) => k.value != null && k.value !== '').length]);
  }
}
fs.writeFileSync('sources.json', JSON.stringify({ retrieved: RETRIEVED, rules: 'capital: name match incl. known spellings · latitude: within 1° · area: within 5% · currency: name match incl. known spellings · continent: exact (UN M49 Americas split by sub-region)', countries: out }));
// summary for the console
const tally = {};
for (const r of silverRows) { tally[r[1]] ||= {}; tally[r[1]][r[3]] = (tally[r[1]][r[3]] || 0) + 1; }
console.log(JSON.stringify(tally, null, 1));
const issues = silverRows.filter((r) => /conflict|1 of 2|other has no/.test(r[3]));
for (const r of issues) console.log(r[0], r[1], 'ours=', r[2], '|', out[r[0]][r[1]].sources.map((s) => `${s.source}: ${s.value} ${s.agree ? '✓' : '✗'}`).join(' · '));
