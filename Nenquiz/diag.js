// Shared by the Level 2 diagnostic views and the event record.
// Context (period, difficulty, category) travels in the URL, so overview → diagnosis → record → back keeps it.
export const ERAS = ['Ancient (before 500)', 'Medieval (500–1499)', 'Early modern (1500–1799)', 'Modern (1800+)'];
export const SHORT = { 'Ancient (before 500)': 'Ancient', 'Medieval (500–1499)': 'Medieval', 'Early modern (1500–1799)': 'Early modern', 'Modern (1800+)': 'Modern' };
export const ECOL = { 'Ancient (before 500)': 'var(--e1)', 'Medieval (500–1499)': 'var(--e2)', 'Early modern (1500–1799)': 'var(--e3)', 'Modern (1800+)': 'var(--e4)' };
export const DIF = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
export const DCOL = { 1: 'var(--d1)', 2: 'var(--d2)', 3: 'var(--d3)' };
export const TIER = { 1: 'Tier 1 (famous)', 2: 'Tier 2', 3: 'Tier 3 (less famous)' };
export const $ = (id) => document.getElementById(id);
export const fmt = (n) => Number(n).toLocaleString('en-US');
export const pct = (a, b, d = 1) => (b ? (100 * a / b).toFixed(d) + '%' : '—');
export const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
export const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
export const eraOf = (y) => (y < 500 ? ERAS[0] : y < 1500 ? ERAS[1] : y < 1800 ? ERAS[2] : ERAS[3]);
export const yearLabel = (y, approx) => (approx ? 'c. ' : '') + (y < 0 ? `${-y} BC` : String(y));
export const centuryLabel = (c) => (c < 0 ? `${-c}s BC` : c === 0 ? 'AD 1–99' : `${c}s`);
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Wide tables scroll inside their own box: make that box reachable by keyboard and named.
new MutationObserver(() => document.querySelectorAll('.tablewrap:not([tabindex])').forEach((w) => {
  w.tabIndex = 0; w.setAttribute('role', 'region');
  w.setAttribute('aria-label', `${w.closest('section')?.querySelector('h2')?.textContent || 'Data'}: table, scrolls sideways`);
})).observe(document.body, { childList: true, subtree: true });

/** Load the snapshot; shows a loading state, and an error state with no figures if it fails. */
export async function loadData(mount) {
  mount.innerHTML = '<div class="status" role="status"><h2>Loading…</h2><p class="sub">Reading the GOLD snapshot.</p></div>';
  try {
    const sim = new URLSearchParams(location.search).get('simulate');
    if (sim === 'error') throw new Error('Simulated network error');
    const r = await fetch('/diagnostic-data.json', { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const D = await r.json();
    const events = D.events.map(([id, desc, year, tier, approx]) => ({ id, desc, year, tier, approx, era: eraOf(year), cent: Math.floor(year / 100) * 100, m: [0, 0, 0] }));
    const by = Object.fromEntries(events.map((e) => [e.id, e]));
    for (const [id, d, n] of D.mentions) by[id].m[d - 1] = n;
    return { snapshot: D.snapshot, events, by, gaps: D.gaps || [], gapQuestions: D.gapQuestions || [], sens: D.sensitivity || null };
  } catch (e) {
    mount.innerHTML = `<div class="status" role="alert"><h2>The data could not be loaded</h2><p class="sub">${esc(e.message)}. No figures are shown rather than zeros that could look real.</p><button type="button" onclick="location.reload()">Try again</button></div>`;
    return null;
  }
}

/** Current context from the URL; category is always History in these views (geography has no events). */
export function context() {
  const q = new URLSearchParams(location.search);
  const era = ERAS.includes(q.get('era')) ? q.get('era') : '';
  const dif = ['1', '2', '3'].includes(q.get('difficulty')) ? +q.get('difficulty') : 0;
  return { era, dif };
}
export function qs(c, extra = {}) {
  const p = new URLSearchParams();
  // the views always show History, but the overview's own category choice is passed through unchanged
  const cat = new URLSearchParams(location.search).get('category');
  if (c.era) p.set('era', c.era); if (c.dif) p.set('difficulty', c.dif); if (cat) p.set('category', cat);
  for (const [k, v] of Object.entries(extra)) if (v != null && v !== '') p.set(k, v);
  return '?' + p.toString();
}
export function setContext(c) {
  try { history.replaceState(null, '', location.pathname + qs(c)); } catch (e) { /* preview */ }
}

/** Header with breadcrumb back to the overview (same filters), tabs between the two views, and freshness. */
export function header(c, page, title, question, snapshot, source = 'gumbel_quiz_gold.event_mentions') {
  const when = new Date(snapshot).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
  return `<div class="top"><div>
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/overview${qs(c)}" id="back-overview">← Overview</a> · Level 2 diagnostic</nav>
      <h1>${esc(title)}</h1><p class="question">${esc(question)}</p></div>
    <div class="meta"><span class="badge">Snapshot, not live</span> <span class="badge">Synthetic questions</span><br>Data as of <b>${when}</b> · Supabase <b>${esc(source)}</b></div></div>
    <nav class="tabs" aria-label="Diagnostic views">
      <a href="/diagnostic-a${qs(c)}" ${page === 'a' ? 'aria-current="page"' : ''}>A · Where the modern share comes from</a>
      <a href="/diagnostic-b${qs(c)}" ${page === 'b' ? 'aria-current="page"' : ''}>B · Period mix by difficulty</a>
      <a href="/diagnostic-c${qs(c)}" ${page === 'c' ? 'aria-current="page"' : ''}>C · Date gaps and difficulty</a>
    </nav>`;
}

/** Filter bar shared with the overview: period + difficulty; category fixed to History. */
export function filterBar(c) {
  return `<div class="filters" role="group" aria-label="Filters (kept from the overview)">
      <label>Period (era of the event)<select id="f-era"><option value="">All periods</option>${ERAS.map((e) => `<option ${c.era === e ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select></label>
      <label>Difficulty<select id="f-dif"><option value="">All levels</option>${[1, 2, 3].map((d) => `<option value="${d}" ${c.dif === d ? 'selected' : ''}>${DIF[d]}</option>`).join('')}</select></label>
      <label>Category<span class="fixed">History (fixed: geography questions have no events)</span></label>
      <button type="button" id="f-reset">Reset filters</button>
    </div><div class="active" id="active" role="status" aria-live="polite"></div>
    <p class="sub" id="scope-note"><b>How the filters combine:</b> Period and Difficulty are <b>global</b>: they come from the overview and go back with you. Category is <b>local</b> to these views: they always show History (geography questions have no events), and your overview category (${esc(catLabel())}) is kept for when you return.</p>`;
}
const catLabel = () => ({ history: 'History', geography: 'Geography' }[new URLSearchParams(location.search).get('category')] || 'All categories');

/** Empty selection: arriving with Category = Geography. Explain instead of silently showing History. */
export function geographyGate(app, c, page, title, question, snapshot, source) {
  if (new URLSearchParams(location.search).get('category') !== 'geography') return false;
  const toHistory = new URLSearchParams(location.search); toHistory.set('category', 'history');
  app.innerHTML = header(c, page, title, question, snapshot, source) + `<div class="empty-state" role="status" style="margin-top:16px">
      <b>No events for this selection.</b><br>The overview is filtered to <b>Geography</b>, and geography questions are not tied to historical events, so this view has nothing to show.
      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px">
        <a href="${location.pathname}?${toHistory}" class="chip" style="text-decoration:none;padding:8px 14px">Show History events instead</a>
        <a href="/overview${qs(c)}">← Back to the overview (Geography kept)</a></div></div>`;
  return true;
}
export function wireFilters(c, rerender) {
  const apply = () => { c.era = $('f-era').value; c.dif = +$('f-dif').value || 0; setContext(c); rerender(); };
  $('f-era').onchange = apply; $('f-dif').onchange = apply;
  $('f-reset').onclick = () => { $('f-era').value = ''; $('f-dif').value = ''; apply(); };
}
export function chips(c) {
  const list = [c.era && ['f-era', `Period: ${c.era}`], c.dif && ['f-dif', `Difficulty: ${DIF[c.dif]}`]].filter(Boolean);
  $('active').innerHTML = (list.length ? `<span>Showing:</span>${list.map(([id, t]) => `<span class="chip">${esc(t)}<button type="button" aria-label="Remove ${esc(t)}" data-clear="${id}">×</button></span>`).join('')}` : '<span>Showing: all periods · all levels</span>') + '<span>· Category: History</span>';
  $('active').querySelectorAll('[data-clear]').forEach((b) => (b.onclick = () => { $(b.dataset.clear).value = ''; $(b.dataset.clear).dispatchEvent(new Event('change')); $(b.dataset.clear).focus(); }));
  // keep the breadcrumb and tabs in sync with the current filters
  const back = $('back-overview'); if (back) back.href = '/overview' + qs(c);
  document.querySelectorAll('.tabs a').forEach((a) => { a.href = a.getAttribute('href').split('?')[0] + qs(c); });
}
/** Mentions of an event at the selected level (or all levels). */
export const mentionsOf = (e, dif) => (dif ? e.m[dif - 1] : e.m[0] + e.m[1] + e.m[2]);
