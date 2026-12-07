// Shows which independent sources back the country facts behind a question.
// Data: /sources.json, built by verify-sources.mjs (World Bank, Wikidata, ISO 4217, UN M49).
import { COUNTRY_FACTS } from './questions.js';
const LABELS = Object.fromEntries(COUNTRY_FACTS.map((c) => [c.id, c.label.replace(/^The /, '')]));
let cache;
async function load() {
  if (cache === undefined) {
    try { cache = await (await fetch('/sources.json')).json(); } catch { cache = null; }
  }
  return cache;
}

const FACT = { cap: 'capital', capof: 'capital', cur: 'currency', cont: 'continent', area: 'area_km2', lat: 'capital_latitude' };
const LABEL = { capital: 'capital', currency: 'currency', continent: 'continent', area_km2: 'area', capital_latitude: 'capital latitude' };
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
/** HTML listing the sources for the facts behind question q, or '' for questions without country facts. */
export async function sourcesFor(q) {
  const parts = q.key.split(':');
  const fact = FACT[parts[0]];
  if (!fact) return '';
  const ids = parts[0] === 'area' || parts[0] === 'lat' ? parts[2].split(',') : [parts[1]];
  const data = await load();
  if (!data) return '';
  const rows = ids.map((id) => ({ id, v: data.countries[id]?.[fact] })).filter((r) => r.v);
  if (!rows.length) return '';
  const both = rows.filter((r) => r.v.status === 'confirmed by 2 sources').length;
  const srcNames = [...new Set(rows.flatMap((r) => r.v.sources.map((s) => s.source)))].join(' and ');
  const one = rows.filter((r) => r.v.status.startsWith('confirmed by 1')).length;
  const scope = rows.filter((r) => r.v.status.startsWith('scope')).length;
  const summary = both === rows.length
    ? `${rows.length === 1 ? 'This fact is' : `All ${rows.length} facts are`} confirmed by 2 independent sources (${srcNames})`
    : [`${both} of ${rows.length} facts confirmed by 2 sources`, one && `${one} by 1 source (difference explained below)`, scope && `${scope} with a documented scope difference`].filter(Boolean).join(' · ');
  const items = rows.map(({ id, v }) => {
    const name = LABELS[id] || id.toUpperCase();
    const srcs = v.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.source)}</a> ${s.agree ? '✓' : '✗'}${s.value != null && s.value !== '' ? ` <span class="src-val">${esc(String(s.value).slice(0, 60))}</span>` : ''}`).join(' · ');
    return `<li><b>${esc(name)}</b> (${LABEL[fact]}): ${srcs}${v.note ? `<br><i>${esc(v.note)}</i>` : ''}</li>`;
  }).join('');
  return `<details class="src"><summary>${esc(summary)}</summary><ul>${items}</ul><p class="src-note">Checked ${esc(data.retrieved)} · ${esc(data.rules)}</p></details>`;
}
