// World-map game: questions about ONE country, built only from facts confirmed by two sources
// (dossiers.json, made by build-dossiers.mjs). Every option belongs to the chosen country:
// its own cities, or values of its own population, area, density and capital.
// A game uses 12 different question types, so nothing repeats within a game.

let DOSSIERS = null, KNOW = null;
export async function loadDossiers() {
  if (!DOSSIERS) {
    const [d, k] = await Promise.all([fetch('/dossiers.json').then((r) => r.json()), fetch('/knowledge.json').then((r) => r.json()).catch(() => ({ countries: {} }))]);
    DOSSIERS = d; KNOW = k;
  }
  return DOSSIERS;
}
const CATEGORY = {
  independenceYear: 'History', unYear: 'History', government: 'History',
  writerOfWork: 'Literature', workOfWriter: 'Literature', nobelWriter: 'Literature', nobelYear: 'Literature',
};
export const categoryOf = (type) => CATEGORY[type] || 'Geography';

// ── helpers ──
const pick = (a, rng) => a[Math.floor(rng() * a.length)];
function shuffle(a, rng) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function sample(a, n, rng) { return shuffle(a, rng).slice(0, n); }
const round2 = (n) => { if (n < 100) return Math.round(n); const p = 10 ** (Math.floor(Math.log10(n)) - 1); return Math.round(n / p) * p; };
const fmtPeople = (n) => n >= 1e6 ? `${(n / 1e6).toLocaleString('en-US', { maximumFractionDigits: n >= 1e7 ? 0 : 1 })} million` : Math.round(n).toLocaleString('en-US');
const fmtKm2 = (n) => `${Math.round(n).toLocaleString('en-US')} km²`;
const fmtDensity = (n) => `${n.toLocaleString('en-US', { maximumFractionDigits: n < 10 ? 1 : 0 })} people per km²`;
const R = Math.PI / 180;
const km = (a, b, wd = false) => {
  const [la1, lo1, la2, lo2] = wd ? [a.wdLat, a.wdLon, b.wdLat, b.wdLon] : [a.lat, a.lon, b.lat, b.lon];
  const h = Math.sin((la2 - la1) * R / 2) ** 2 + Math.cos(la1 * R) * Math.cos(la2 * R) * Math.sin((lo2 - lo1) * R / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
const finish = (q, right, wrong, rng) => { const opts = shuffle([right, ...wrong], rng); return { ...q, opts, a: opts.indexOf(right) }; };

// Source links for the facts behind a question
const SRC = {
  city: (c) => [{ label: 'GeoNames', url: `https://www.geonames.org/${c.gn}` }, { label: 'Wikidata', url: `https://www.wikidata.org/wiki/${c.qid}` }],
  country: (id, d, what) => [
    { label: 'World Bank', url: what === 'population' ? `https://api.worldbank.org/v2/country/${id}/indicator/SP.POP.TOTL?format=json&mrnev=1` : what === 'area' ? `https://api.worldbank.org/v2/country/${id}/indicator/AG.SRF.TOTL.K2?format=json&mrnev=1` : `https://api.worldbank.org/v2/country/${id}?format=json` },
    { label: 'Wikidata', url: `https://www.wikidata.org/wiki/${d.qid}` },
  ],
};
const citySources = (cities) => cities.map((c) => ({ about: c.name, links: SRC.city(c) }));

// Numeric options: the right option must be the nearest option to EVERY source value.
const FACTORS = { 1: [0.3, 0.45, 2.2, 3.5], 2: [0.55, 0.7, 1.45, 1.8], 3: [0.72, 0.82, 1.22, 1.38] };
function numericOptions(values, want, rng, fmt) {
  const truth = values[0];
  for (let t = 0; t < 30; t++) {
    const fs = sample(FACTORS[want], 3, rng);
    const nums = [round2(truth), ...fs.map((f) => round2(truth * f * (0.95 + rng() * 0.1)))];
    if (new Set(nums).size < 4 || nums.some((n) => n <= 0)) continue;
    const nearestIsRight = values.every((v) => nums.reduce((best, n, i) => (Math.abs(Math.log(n / v)) < Math.abs(Math.log(nums[best] / v)) ? i : best), 0) === 0);
    if (!nearestIsRight) continue;
    return { right: fmt(nums[0]), wrong: nums.slice(1).map(fmt) };
  }
  return null;
}
// A set of 4 cities where one extreme is the same under both sources, with a gap that fits the difficulty
function extremeSet(pool, n, score, wdScore, gaps, want, rng, mode = 'max') {
  if (pool.length < n) return null;
  for (let t = 0; t < 60; t++) {
    const set = sample(pool, n, rng);
    const by = (f) => [...set].sort((a, b) => (mode === 'max' ? f(b) - f(a) : f(a) - f(b)));
    const s1 = by(score), s2 = by(wdScore);
    if (s1[0] !== s2[0]) continue;
    const gap = Math.abs(score(s1[0]) - score(s1[1]));
    const g2 = Math.abs(wdScore(s2[0]) - wdScore(s2[1]));
    const level = gap >= gaps[0] ? 1 : gap >= gaps[1] ? 2 : gap >= gaps[2] ? 3 : 0;
    if (!level || g2 < gaps[2]) continue;
    if (level === want || t > 45) return { set, best: s1[0] };
  }
  return null;
}

// Year options near the true year; spacing by difficulty, kept within [min, max].
function yearOptions(y, want, rng, min = -3000, max = 2026) {
  const [lo, hi] = { 1: [40, 160], 2: [12, 45], 3: [3, 12] }[want];
  for (let t = 0; t < 40; t++) {
    const set = new Set([y]);
    while (set.size < 4) {
      const d = Math.round(lo + rng() * (hi - lo)) * (rng() < 0.5 ? -1 : 1);
      const v = y + d;
      if (v >= min && v <= max && v !== 0) set.add(v);
      if (set.size < 4 && ++t > 400) break;
    }
    if (set.size === 4) { const vals = [...set].map((v) => (v < 0 ? `${-v} BC` : String(v))); return { right: vals[0], wrong: vals.slice(1) }; }
  }
  return null;
}
const GOV = ['absolute monarchy', 'constitutional monarchy', 'presidential republic', 'semi-presidential republic', 'parliamentary republic', 'one-party state'];
const FB_LINK = (k) => ({ label: 'CIA World Factbook', url: k.factbook || 'https://github.com/factbook/factbook.json' });
const WD_LINK = (q) => ({ label: 'Wikidata', url: `https://www.wikidata.org/wiki/${q}` });
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ── question types (each: (ctx, want, rng) → question | null) ──
const TYPES = {
  // History
  independenceYear({ d, k }, want, rng) {
    const ind = k?.independence;
    if (!ind?.year || (!ind.from && !ind.note)) return null;
    const o = yearOptions(ind.year, want, rng);
    if (!o) return null;
    const q = ind.from ? `In which year did ${d.name} become independent from ${ind.from.replace(/^the /, 'the ')}?` : `${d.name}'s history: in which year did this happen — “${cap1(ind.note)}”?`;
    return finish({ type: 'independenceYear', q, fact: `${ind.year}: ${ind.from ? `independence from ${ind.from}` : ind.note}. The CIA World Factbook and Wikidata agree on the year.`,
      sources: [{ about: `${d.name}: independence / foundation`, links: [FB_LINK(k), WD_LINK(k.qid)] }] }, o.right, o.wrong, rng);
  },
  unYear({ d, k }, want, rng) {
    if (!k?.un) return null;
    const o = yearOptions(k.un.year, want, rng, 1945, 2011);
    if (!o) return null;
    return finish({ type: 'unYear', q: `In which year did ${d.name} join the United Nations?`,
      fact: `${d.name} was admitted on ${k.un.date.split('-').reverse().join('/')} (UN member states list; Wikidata agrees).`,
      sources: [{ about: `${d.name}: UN membership`, links: [{ label: 'United Nations', url: 'https://www.un.org/en/about-us/member-states' }, WD_LINK(k.qid)] }] }, o.right, o.wrong, rng);
  },
  government({ d, k }, want, rng) {
    if (!k?.government) return null;
    const right = k.government.value;
    const near = { 'parliamentary republic': ['semi-presidential republic', 'presidential republic', 'constitutional monarchy'], 'presidential republic': ['semi-presidential republic', 'parliamentary republic', 'one-party state'] };
    const pool = want === 3 && near[right] ? near[right] : GOV.filter((g) => g !== right);
    return finish({ type: 'government', q: `What is ${d.name}'s form of government?`,
      fact: `CIA World Factbook: “${k.government.fb}”. Wikidata: ${k.government.wd.join(', ')}.`,
      sources: [{ about: `${d.name}: government`, links: [FB_LINK(k), WD_LINK(k.qid)] }] }, cap1(right), sample(pool, 3, rng).map(cap1), rng);
  },
  // Geography (Factbook + Wikidata)
  highestPoint({ d, k }, want, rng) {
    const hp = k?.highest;
    // one name per peak: drop options with the same height as one already kept (e.g. Pointe Walker = Grandes Jorasses)
    const others = (hp?.others || []).filter((m, i, a) => a.findIndex((x) => x.elev === m.elev) === i);
    if (!hp || others.length < 3) return null;
    const wrong = want === 1 ? sample(others, 3, rng) : others.slice(0, 3);
    return finish({ type: 'highestPoint', q: `What is the highest point in ${d.name}?`,
      fact: `${hp.name}, about ${hp.elev.toLocaleString('en-US')} m (CIA World Factbook and Wikidata agree). The other options are lower mountains of ${d.name}.`,
      sources: [{ about: `${d.name}: highest point`, links: [FB_LINK(k), WD_LINK(hp.qid)] }, ...wrong.map((m) => ({ about: m.name, links: [WD_LINK(m.qid)] }))] }, hp.name, wrong.map((m) => m.name), rng);
  },
  highestElevation({ d, k }, want, rng) {
    const hp = k?.highest;
    if (!hp) return null;
    const o = numericOptions([hp.elev, hp.wdElev || hp.elev], want, rng, (n) => `${n.toLocaleString('en-US')} m`);
    if (!o) return null;
    return finish({ type: 'highestElevation', q: `About how high is ${hp.name}, the highest point in ${d.name}?`,
      fact: `${hp.name}: ${hp.elev.toLocaleString('en-US')} m (CIA World Factbook)${hp.wdElev ? `; Wikidata: ${hp.wdElev.toLocaleString('en-US')} m` : ''}.`,
      sources: [{ about: hp.name, links: [FB_LINK(k), WD_LINK(hp.qid)] }] }, o.right, o.wrong, rng);
  },
  // Literature (Wikidata + Open Library; Nobel Prize API)
  writerOfWork({ d, k }, want, rng) {
    const works = k?.works || [];
    const writers = k?.writers || [];
    if (!works.length || writers.length < 4) return null;
    const w = pick(want === 1 ? works.slice(0, 4) : works, rng);
    const others = writers.filter((x) => x.qid !== w.authorQid);
    if (others.length < 3) return null;
    const wrong = sample(want === 3 ? others.slice(0, 5) : others, 3, rng);
    return finish({ type: 'writerOfWork', q: `Which writer from ${d.name} wrote “${w.title}”?`,
      fact: `“${w.title}” is by ${w.author} (Wikidata; confirmed in Open Library).`,
      sources: [{ about: `“${w.title}”`, links: [WD_LINK(w.qid), { label: 'Open Library', url: w.openLibrary }] }] }, w.author, wrong.map((x) => x.name), rng);
  },
  workOfWriter({ d, k }, want, rng) {
    const works = k?.works || [];
    const authors = [...new Set(works.map((w) => w.authorQid))];
    if (authors.length < 4) return null;
    const w = pick(works, rng);
    const others = works.filter((x) => x.authorQid !== w.authorQid);
    const wrong = [];
    for (const x of shuffle(others, rng)) if (!wrong.some((y) => y.title === x.title) && x.title !== w.title) { wrong.push(x); if (wrong.length === 3) break; }
    if (wrong.length < 3) return null;
    return finish({ type: 'workOfWriter', q: `Which of these works was written by ${w.author}?`,
      fact: [w, ...wrong].map((x) => `“${x.title}” — ${x.author}`).join(' · ') + '.',
      sources: [w, ...wrong].map((x) => ({ about: `“${x.title}”`, links: [WD_LINK(x.qid), { label: 'Open Library', url: x.openLibrary }] })) }, `“${w.title}”`, wrong.map((x) => `“${x.title}”`), rng);
  },
  nobelWriter({ d, k }, want, rng) {
    const nob = k?.nobel || [];
    if (!nob.length) return null;
    const l = pick(nob, rng);
    const winners = new Set(nob.map((x) => x.qid));
    const others = (k.writers || []).filter((x) => !winners.has(x.qid));
    if (others.length < 3) return null;
    return finish({ type: 'nobelWriter', q: `Which writer from ${d.name} won the Nobel Prize in Literature in ${l.year}?`,
      fact: `${l.name} won the Nobel Prize in Literature in ${l.year} (Nobel Prize records; Wikidata agrees).`,
      sources: [{ about: l.name, links: [{ label: 'Nobel Prize', url: `https://www.nobelprize.org/prizes/literature/${l.year}/summary/` }, WD_LINK(l.qid)] }] }, l.name, sample(others, 3, rng).map((x) => x.name), rng);
  },
  nobelYear({ d, k }, want, rng) {
    const nob = k?.nobel || [];
    if (!nob.length) return null;
    const l = pick(nob, rng);
    const o = yearOptions(l.year, want, rng, 1901, 2025);
    if (!o) return null;
    return finish({ type: 'nobelYear', q: `In which year did ${l.name} of ${d.name} win the Nobel Prize in Literature?`,
      fact: `${l.name}: Nobel Prize in Literature ${l.year} (Nobel Prize records; Wikidata agrees).`,
      sources: [{ about: l.name, links: [{ label: 'Nobel Prize', url: `https://www.nobelprize.org/prizes/literature/${l.year}/summary/` }, WD_LINK(l.qid)] }] }, o.right, o.wrong, rng);
  },
  // Geography (cities, population, area)
  capital({ d, cities, cap }, want, rng) {
    if (!cap) return null;
    const others = cities.filter((c) => c !== cap).sort((a, b) => b.pop - a.pop);
    if (others.length < 3) return null;
    // hard: the biggest non-capital cities (most confusing); easy: smaller ones
    const pool = want === 3 ? others.slice(0, 4) : want === 2 ? others.slice(0, 8) : others.slice(3);
    const wrong = sample(pool.length >= 3 ? pool : others, 3, rng);
    return finish({ type: 'capital', q: `What is the capital of ${d.name}?`, fact: `${cap.name} is the capital of ${d.name}.`,
      sources: [{ about: `capital of ${d.name}`, links: SRC.country(d.id, d, 'capital') }] }, cap.name, wrong.map((c) => c.name), rng);
  },
  biggestCity({ d, cities, popCities, cap }, want, rng) {
    // A claim about the whole country needs the country's true #1 (over ALL verified places) to have agreed figures.
    const all = [...cities].sort((a, b) => b.pop - a.pop);
    const capIsTop = cap && all[0] === cap;
    const field = capIsTop ? all.filter((c) => c !== cap) : all;
    const best = field[0];
    const pool = popCities.filter((c) => c !== (capIsTop ? cap : null));
    const sorted = [...pool].sort((a, b) => b.pop - a.pop);
    if (!best || !best.popOk || sorted.length < 4 || sorted[0] !== best || [...pool].sort((a, b) => b.wdPop - a.wdPop)[0] !== best) {
      // fall back to a comparison that only claims something about the four cities shown
      const r = extremeSet(popCities, 4, (c) => Math.log(c.pop), (c) => Math.log(c.wdPop), [Math.log(2.5), Math.log(1.6), Math.log(1.2)], want, rng, 'max');
      if (!r) return null;
      return finish({ type: 'biggestCity', q: `Which of these cities in ${d.name} has the most inhabitants?`,
        fact: [...r.set].sort((a, b) => b.pop - a.pop).map((c) => `${c.name} ${fmtPeople(c.pop)}`).join(' · ') + '.', sources: citySources(r.set) },
        r.best.name, r.set.filter((c) => c !== r.best).map((c) => c.name), rng);
    }
    const wrong = sample(want === 3 ? sorted.slice(1, 4) : want === 2 ? sorted.slice(1, 7) : sorted.slice(3), 3, rng);
    if (wrong.length < 3) return null;
    return finish({ type: 'biggestCity', q: capIsTop ? `Apart from the capital, which is the most populous city in ${d.name}?` : `Which is the most populous city in ${d.name}?`,
      fact: [best, ...wrong].sort((a, b) => b.pop - a.pop).map((c) => `${c.name} ${fmtPeople(c.pop)}`).join(' · ') + '.',
      sources: citySources([best, ...wrong]) }, best.name, wrong.map((c) => c.name), rng);
  },
  capitalShare({ d, cap }, want, rng) {
    if (!cap || !cap.popOk || !d.population) return null;
    const vals = [100 * cap.pop / d.population.value, 100 * cap.wdPop / d.population.wd];
    const o = numericOptions(vals.map((v) => Math.max(v, 0.5)), want, rng, (n) => `${n}%`);
    if (!o) return null;
    return finish({ type: 'capitalShare', q: `About what share of ${d.name}'s population lives in ${cap.name}?`,
      fact: `${cap.name} ${fmtPeople(cap.pop)} of ${fmtPeople(d.population.value)} people ≈ ${Math.round(vals[0])}% (city limits, not the metro area).`,
      sources: [...citySources([cap]), { about: `population of ${d.name}`, links: SRC.country(d.id, d, 'population') }] }, o.right, o.wrong, rng);
  },
  smallestCity({ d, popCities }, want, rng) {
    if (popCities.length < 4) return null;
    const r = extremeSet(popCities, 4, (c) => Math.log(c.pop), (c) => Math.log(c.wdPop), [Math.log(2.5), Math.log(1.6), Math.log(1.2)], want, rng, 'min');
    if (!r) return null;
    return finish({ type: 'smallestCity', q: `Which of these cities in ${d.name} has the fewest inhabitants?`,
      fact: [...r.set].sort((a, b) => b.pop - a.pop).map((c) => `${c.name} ${fmtPeople(c.pop)}`).join(' · ') + '.', sources: citySources(r.set) },
      r.best.name, r.set.filter((c) => c !== r.best).map((c) => c.name), rng);
  },
  ...Object.fromEntries([['north', 'lat', 'max'], ['south', 'lat', 'min'], ['east', 'lon', 'max'], ['west', 'lon', 'min']].map(([dir, axis, mode]) => [dir, ({ d, cities }, want, rng) => {
    if (cities.length < 4) return null;
    const wdAxis = axis === 'lat' ? 'wdLat' : 'wdLon';
    const r = extremeSet(cities, 4, (c) => c[axis], (c) => c[wdAxis], [2, 0.8, 0.3], want, rng, mode);
    if (!r) return null;
    const fmtC = (c) => axis === 'lat' ? `${c.name} ${Math.abs(c.lat).toFixed(1)}°${c.lat >= 0 ? 'N' : 'S'}` : `${c.name} ${Math.abs(c.lon).toFixed(1)}°${c.lon >= 0 ? 'E' : 'W'}`;
    return finish({ type: dir, q: `Which of these cities in ${d.name} lies furthest ${dir}?`,
      fact: [...r.set].sort((a, b) => (mode === 'max' ? b[axis] - a[axis] : a[axis] - b[axis])).map(fmtC).join(' · ') + '.', sources: citySources(r.set) },
      r.best.name, r.set.filter((c) => c !== r.best).map((c) => c.name), rng);
  }])),
  population({ d }, want, rng) {
    if (!d.population) return null;
    const o = numericOptions([d.population.value, d.population.wd], want, rng, fmtPeople);
    if (!o) return null;
    return finish({ type: 'population', q: `About how many people live in ${d.name}?`,
      fact: `About ${fmtPeople(d.population.value)} (World Bank, ${d.population.year}); Wikidata: ${fmtPeople(d.population.wd)}.`,
      sources: [{ about: `population of ${d.name}`, links: SRC.country(d.id, d, 'population') }] }, o.right, o.wrong, rng);
  },
  area({ d }, want, rng) {
    if (!d.area) return null;
    const o = numericOptions([d.area.value], want, rng, fmtKm2);
    if (!o) return null;
    return finish({ type: 'area', q: `What is the approximate area of ${d.name}?`, fact: `${d.name} covers about ${fmtKm2(d.area.value)}.`,
      sources: [{ about: `area of ${d.name}`, links: SRC.country(d.id, d, 'area') }] }, o.right, o.wrong, rng);
  },
  density({ d }, want, rng) {
    if (!d.population || !d.area) return null;
    const o = numericOptions([d.population.value / d.area.value, d.population.wd / d.area.value], want, rng, (n) => fmtDensity(n));
    if (!o) return null;
    return finish({ type: 'density', q: `About how densely populated is ${d.name}?`,
      fact: `${fmtPeople(d.population.value)} people on ${fmtKm2(d.area.value)} ≈ ${fmtDensity(d.population.value / d.area.value)}.`,
      sources: [{ about: `population of ${d.name}`, links: SRC.country(d.id, d, 'population') }, { about: `area of ${d.name}`, links: SRC.country(d.id, d, 'area') }] }, o.right, o.wrong, rng);
  },
  capitalPopulation({ d, cap }, want, rng) {
    if (!cap || !cap.popOk) return null;
    const o = numericOptions([cap.pop, cap.wdPop], want, rng, fmtPeople);
    if (!o) return null;
    return finish({ type: 'capitalPopulation', q: `About how many people live in ${cap.name}, the capital of ${d.name}?`,
      fact: `${cap.name}: ${fmtPeople(cap.pop)} (GeoNames); Wikidata: ${fmtPeople(cap.wdPop)}.`, sources: citySources([cap]) }, o.right, o.wrong, rng);
  },
  cityBySize({ d, popCities, cap }, want, rng) {
    const pool = popCities.filter((c) => c !== cap);
    if (pool.length < 4) return null;
    const minRatio = { 1: 2.2, 2: 1.6, 3: 1.3 }[want];
    for (let t = 0; t < 40; t++) {
      const target = pick(pool, rng);
      const others = pool.filter((c) => c !== target && Math.max(c.pop / target.pop, target.pop / c.pop) >= minRatio && Math.max(c.wdPop / target.wdPop, target.wdPop / c.wdPop) >= minRatio);
      if (others.length < 3) continue;
      const wrong = sample(others, 3, rng);
      return finish({ type: 'cityBySize', q: `Which city in ${d.name} has about ${fmtPeople(round2(target.pop))} inhabitants?`,
        fact: [target, ...wrong].sort((a, b) => b.pop - a.pop).map((c) => `${c.name} ${fmtPeople(c.pop)}`).join(' · ') + '.', sources: citySources([target, ...wrong]) },
        target.name, wrong.map((c) => c.name), rng);
    }
    return null;
  },
  nearestToCapital({ d, cities, cap }, want, rng) {
    if (!cap) return null;
    const pool = cities.filter((c) => c !== cap && c.wdLat != null);
    if (pool.length < 4) return null;
    const gaps = [150, 60, 20];
    const r = extremeSet(pool, 4, (c) => km(c, cap), (c) => km(c, cap, true), gaps, want, rng, 'min');
    if (!r) return null;
    return finish({ type: 'nearestToCapital', q: `Which of these cities is closest to ${cap.name}?`,
      fact: [...r.set].sort((a, b) => km(a, cap) - km(b, cap)).map((c) => `${c.name} ${Math.round(km(c, cap))} km`).join(' · ') + ` (straight-line distance from ${cap.name}).`,
      sources: citySources([cap, ...r.set]) }, r.best.name, r.set.filter((c) => c !== r.best).map((c) => c.name), rng);
  },
  secondCity({ d, cities, popCities }, want, rng) {
    const all = [...cities].sort((a, b) => b.pop - a.pop);
    const byGn = [...popCities].sort((a, b) => b.pop - a.pop), byWd = [...popCities].sort((a, b) => b.wdPop - a.wdPop);
    // the country's real #1 and #2 must both have agreed figures and the same order in both sources
    if (byGn.length < 5 || all[0] !== byGn[0] || all[1] !== byGn[1] || byGn[0] !== byWd[0] || byGn[1] !== byWd[1]) return null;
    const second = byGn[1];
    const wrong = sample(want === 3 ? [byGn[0], ...byGn.slice(2, 4)] : want === 2 ? [byGn[0], ...byGn.slice(2, 7)] : byGn.slice(2), 3, rng);
    if (wrong.length < 3) return null;
    return finish({ type: 'secondCity', q: `Which is the second most populous city in ${d.name}?`,
      fact: byGn.slice(0, 5).map((c, i) => `${i + 1}. ${c.name} ${fmtPeople(c.pop)}`).join(' · ') + '.', sources: citySources([second, ...wrong]) },
      second.name, wrong.map((c) => c.name), rng);
  },
  distance({ d, cities }, want, rng) {
    const pool = cities.filter((c) => c.wdLat != null);
    if (pool.length < 2) return null;
    for (let t = 0; t < 20; t++) {
      const [a, b] = sample(pool.slice(0, 8), 2, rng);
      if (!a || !b) return null;
      const g = km(a, b), w = km(a, b, true);
      if (g < 40) continue;
      const o = numericOptions([g, w], want, rng, (n) => `${Math.round(n).toLocaleString('en-US')} km`);
      if (!o) continue;
      return finish({ type: 'distance', q: `About how far apart are ${a.name} and ${b.name} (in a straight line)?`,
        fact: `${a.name} → ${b.name}: about ${Math.round(g).toLocaleString('en-US')} km in a straight line (from GeoNames coordinates; Wikidata gives ${Math.round(w).toLocaleString('en-US')} km).`,
        sources: citySources([a, b]) }, o.right, o.wrong, rng);
    }
    return null;
  },
  nearestToBiggest({ d, cities, popCities, cap }, want, rng) {
    const anchor = [...popCities].filter((c) => c !== cap).sort((a, b) => b.pop - a.pop)[0];
    if (!anchor) return null;
    const pool = cities.filter((c) => c !== anchor && c !== cap && c.wdLat != null);
    if (pool.length < 4) return null;
    const r = extremeSet(pool, 4, (c) => km(c, anchor), (c) => km(c, anchor, true), [150, 60, 20], want, rng, 'min');
    if (!r) return null;
    return finish({ type: 'nearestToBiggest', q: `Which of these cities is closest to ${anchor.name}?`,
      fact: [...r.set].sort((a, b) => km(a, anchor) - km(b, anchor)).map((c) => `${c.name} ${Math.round(km(c, anchor))} km`).join(' · ') + ` (straight-line distance from ${anchor.name}).`,
      sources: citySources([anchor, ...r.set]) }, r.best.name, r.set.filter((c) => c !== r.best).map((c) => c.name), rng);
  },
  farthestFromCapital({ d, cities, cap }, want, rng) {
    if (!cap) return null;
    const pool = cities.filter((c) => c !== cap && c.wdLat != null);
    if (pool.length < 4) return null;
    const r = extremeSet(pool, 4, (c) => km(c, cap), (c) => km(c, cap, true), [300, 100, 30], want, rng, 'max');
    if (!r) return null;
    return finish({ type: 'farthestFromCapital', q: `Which of these cities is farthest from ${cap.name}?`,
      fact: [...r.set].sort((a, b) => km(b, cap) - km(a, cap)).map((c) => `${c.name} ${Math.round(km(c, cap))} km`).join(' · ') + ` (straight-line distance from ${cap.name}).`,
      sources: citySources([cap, ...r.set]) }, r.best.name, r.set.filter((c) => c !== r.best).map((c) => c.name), rng);
  },
};
export const TYPE_NAMES = Object.keys(TYPES);

function context(id) {
  const d = { ...DOSSIERS.countries[id], id };
  const cities = d.cities || [];
  return { d, k: KNOW?.countries?.[id] || null, cities, popCities: cities.filter((c) => c.popOk && c.wdPop), cap: cities.find((c) => c.capital) || null };
}

/** Question types this country can support (at any difficulty; several tries because sets are random). */
export function availableTypes(id, rng = Math.random) {
  if (!DOSSIERS?.countries[id]) return [];
  const ctx = context(id);
  return TYPE_NAMES.filter((t) => [1, 2, 3].some((w) => [0, 1, 2, 3].some(() => TYPES[t](ctx, w, rng))));
}

// Variety: at most 2 compass questions and 2 closest/farthest questions per game (relaxed only if needed to reach 12).
const GROUP = { north: 'compass', south: 'compass', east: 'compass', west: 'compass', nearestToCapital: 'proximity', farthestFromCapital: 'proximity', nearestToBiggest: 'proximity' };
/** Plan a game: 12 different question types in random order (null if the country can't support 12). */
export function planGame(id, rng = Math.random) {
  const all = availableTypes(id, rng);
  if (all.length < 12) return null;
  // History and literature first (up to 3 + 4), then geography; keeps every game a mix of the three topics.
  const hist = shuffle(all.filter((t) => categoryOf(t) === 'History'), rng).slice(0, 3);
  const lit = shuffle(all.filter((t) => categoryOf(t) === 'Literature'), rng).slice(0, 4);
  const types = [...hist, ...lit, ...shuffle(all.filter((t) => categoryOf(t) === 'Geography'), rng), ...shuffle(all, rng)];
  const plan = [], used = {};
  for (const t of types) { if (plan.includes(t)) continue; const g = GROUP[t]; if (g && (used[g] || 0) >= 2) continue; plan.push(t); if (g) used[g] = (used[g] || 0) + 1; if (plan.length === 12) break; }
  for (const t of types) { if (plan.length === 12) break; if (!plan.includes(t)) plan.push(t); }
  return shuffle(plan, rng);
}

/** One question of the given type; tries the wanted difficulty first. `seen` holds question texts+answers already asked. */
export function countryQuestionOfType(id, type, want, seen = new Set(), rng = Math.random) {
  const ctx = context(id);
  for (const w of [want, ...[1, 2, 3].filter((x) => x !== want)]) {
    for (let t = 0; t < 25; t++) {
      const q = TYPES[type](ctx, w, rng);
      if (!q) break;
      const key = `${id}:${type}:${q.q}:${[...q.opts].sort().join('|')}`;
      if (seen.has(key)) continue;
      return { ...q, key, difficulty: w, category: categoryOf(q.type) };
    }
  }
  return null;
}
