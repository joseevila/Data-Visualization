// End-to-end check of the live app in headless Chrome (DevTools protocol, no packages).
// Run: node tests/e2e.mjs [baseUrl]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const BASE = process.argv[2] || 'https://nenquiz-history.vercel.app';
const SHOTS = new URL('../screenshots/', import.meta.url);
const prof = fs.mkdtempSync('/tmp/e2e-');
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=9333', `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((t) => t.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let n = 0; const wait = new Map(), errors = []; let paused = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); else if (d.method === 'Fetch.requestPaused') paused.push(d.params.requestId); };
const send = (method, params = {}) => new Promise((res) => { const id = ++n; wait.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const js = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: w < 500 ? 2 : 1, mobile: w < 500 });
const until = async (e, ms = 15000) => { for (let t = 0; t < ms; t += 150) { if (await js(e)) return true; await sleep(150); } return false; };
const ready = () => until(`document.readyState==='complete' && !document.querySelector('#app[aria-busy=true]') && !/^Loading/.test(document.querySelector('.status h2')?.textContent||'')`);
const go = async (p) => { await send('Page.navigate', { url: BASE + p }); await sleep(400); await ready(); await sleep(500); };
const click = async (sel) => { const ok = await js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.click(); return true})()`); await sleep(500); await ready(); await sleep(500); return ok; };
const key = async (k, mod = 0) => { const code = { Tab: 9, Enter: 13, Escape: 27 }[k]; const p = { key: k, code: k, windowsVirtualKeyCode: code, modifiers: mod }; await send('Input.dispatchKeyEvent', { type: 'keyDown', ...p, ...(k === 'Enter' ? { text: '\r' } : {}) }); await send('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); await sleep(120); };
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(new URL(name + '.png', SHOTS), Buffer.from(r.result.data, 'base64')); };
const log = []; const check = (area, name, ok, seen) => { log.push({ area, name, ok: !!ok, seen: String(seen).slice(0, 150) }); };
const text = () => js(`document.body.innerText.replace(/\\s+/g,' ')`);
const has = async (s) => (await text()).includes(s);
const E = 'era=Modern+%281800%2B%29&difficulty=3';
await size(1280, 900);

// 1 · journeys
for (const v of ['a', 'b', 'c']) {
  await go(`/overview?${E}`);
  check('journey', `${v}: overview headline`, await has('329,992 of 533,078'), '61.9%');
  await click(`#go-${v}`);
  check('journey', `${v}: view keeps filters`, await js(`document.getElementById('f-era')?.value==='Modern (1800+)' && document.getElementById('f-dif').value==='3'`), await js('location.search'));
  const sel = v === 'a' ? '#drill' : v === 'b' ? '[data-drill="3"]' : '.drill a[href*="lvl=&gap"], .drill a[href*="gap=2"]:last-of-type';
  await click(sel); await until(`document.getElementById('count')`);
  const count = await js(`document.getElementById('count')?.textContent`);
  const want = { a: '41 records', b: '128,157 records', c: '107,232 records' }[v];
  check('journey', `${v}: detail count`, count === want, count);
  await click('tbody a.rec'); 
  check('journey', `${v}: record panel opens`, await js(`!!document.querySelector('#panel dl')`), await js(`document.querySelector('#panel h2')?.textContent`));
  await click('#back-view');
  check('journey', `${v}: back returns to view with filters`, await js(`location.pathname==='/diagnostic-${v}' && document.getElementById('f-dif').value==='3' && !!document.getElementById('f-era').value`), await js('location.pathname+location.search'));
  check('journey', `${v}: focus restored on return`, await js(`document.activeElement!==document.body`), await js(`document.activeElement.tagName+' '+(document.activeElement.textContent||'').trim().slice(0,30)`));
  await click('#f-reset');
  check('journey', `${v}: reset clears filters`, await js(`!document.getElementById('f-era').value && !document.getElementById('f-dif').value`), await js(`document.getElementById('active').textContent.trim()`));
  await click('#back-overview');
  check('journey', `${v}: overview after reset shows all`, await js(`location.pathname==='/overview' && !/difficulty=|era=/.test(location.search)`), await js('location.search||"(no filters)"'));
}
await go(`/diagnostic-b?${E}`);
const ev = await js(`document.querySelector('#c4 a')?.getAttribute('href')`);
check('journey', 'view B event table drills into the explorer', /^\/detail\?/.test(ev || ''), ev);

// 2 · empty states
await go(`/overview?${E}&category=geography`); check('empty', 'overview: geography', await has('No history questions in this selection'), 'message'); 
for (const p of ['diagnostic-a', 'diagnostic-b', 'diagnostic-c', 'detail']) { await go(`/${p}?${E}&category=geography`); check('empty', `${p}: geography`, await has('No events for this selection'), 'empty state'); }
await go(`/detail?${E}&view=a&q=zzzz`); check('empty', 'explorer: search with no match', await has('No records match'), 'message');
await click('#clear'); check('empty', 'explorer: clear restores records', await has('41 records'), await js(`document.getElementById('count').textContent`));
await go(`/detail?${E}&view=a&id=atlantis`); await until(`/Unknown record/.test(document.body.innerText)`); check('empty', 'explorer: unknown id', await has('Unknown record ID'), 'message');

// 3 · loading → error → retry (requests really held / blocked by the browser)
async function recovery(label, path, file, shotName) {
  paused = []; await send('Fetch.enable', { patterns: [{ urlPattern: `*${file}*` }] });
  await send('Page.navigate', { url: BASE + path }); await until(`/Loading/.test(document.body.innerText)`, 6000); await sleep(500);
  check('state', `${label}: loading shown while ${file} is held`, await js(`/Loading/.test(document.body.innerText)`), (await text()).slice(0, 90));
  for (const requestId of paused) await send('Fetch.failRequest', { requestId, errorReason: 'Failed' });
  await send('Fetch.disable');
  const err = await until(`/could not be loaded/i.test(document.body.innerText)`, 8000);
  check('state', `${label}: error when request fails`, err, (await text()).slice(0, 110));
  check('state', `${label}: no figures during error`, !(await has('329,992')), 'no numbers');
  if (shotName) await shot(shotName);
  const clicked = await js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/try again|retry/i.test(b.textContent)); if(!b) return false; b.click(); return true})()`);
  await sleep(800); await ready(); const ok = await until(`/329,992/.test(document.body.innerText)`, 15000);
  check('state', `${label}: retry recovers`, clicked && ok, ok ? 'figures back' : (await text()).slice(0, 90));
}
await recovery('overview', `/overview?${E}`, 'overview-data.json', null);
await recovery('view A', `/diagnostic-a?${E}`, 'diagnostic-data.json', 'f3-recovery-error');
await recovery('explorer records', `/detail?${E}&view=b`, 'chrono-3.bin', null);
await go(`/overview?${E}&simulate=error`); check('state', 'overview ?simulate=error', await has('could not'), (await text()).slice(0, 90));

// 4 · metric consistency
const P = [['/overview', '329,992 of 533,078'], ['/diagnostic-a', '329,992 of 533,078'], ['/diagnostic-b', '61.9%'], ['/diagnostic-c', '61.9%'], ['/detail', '329,992']];
for (const [p, s] of P) { await go(`${p}?${E}${p === '/detail' ? '&view=b' : ''}`); check('metric', `${p} agrees`, await has(s) && await has('61.9%'), s); }

// 5 · keyboard, labels, narrow layout
const pages = { overview: `/overview?${E}`, 'view-a': `/diagnostic-a?${E}`, 'view-b': `/diagnostic-b?${E}`, 'view-c': `/diagnostic-c?${E}`, 'detail-a': `/detail?${E}&view=a&id=sputnik`, 'detail-b': `/detail?${E}&view=b` };
for (const [name, p] of Object.entries(pages)) {
  await size(1280, 900); await go(p);
  const unl = await js(`[...document.querySelectorAll('select,input,button,a[href]')].filter(e=>e.offsetParent&&!((e.getAttribute('aria-label')||e.textContent||'').trim()||e.labels?.length)).length`);
  check('labels', `${name}: every control has a name`, unl === 0, unl + ' unnamed');
  await js('document.activeElement.blur(); scrollTo(0,0)'); let invisible = 0, seen = 0;
  for (let i = 0; i < 25; i++) { await key('Tab'); const r = await js(`(()=>{const e=document.activeElement; if(e===document.body) return null; const s=getComputedStyle(e); return (s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0) || (e.classList.contains('bar-hit') && parseFloat(s.strokeWidth)>=3 && s.stroke!=='none')})()`); if (r !== null) { seen++; if (!r) invisible++; } }
  check('keyboard', `${name}: 25 Tabs show visible focus`, seen > 10 && !invisible, `${seen} stops, ${invisible} without outline`);
  await size(375, 812); await go(p);
  const o = await js(`document.documentElement.scrollWidth - 375`);
  check('narrow', `${name}: no page-wide sideways scroll at 375px`, o <= 0, o + 'px overflow');
  const wide = await js(`[...document.querySelectorAll('.tablewrap')].filter(w=>w.scrollWidth>w.clientWidth+1).map(w=>w.tabIndex===0&&!!w.getAttribute('aria-label'))`);
  check('narrow', `${name}: wide tables scroll by keyboard and are labelled`, wide.every(Boolean), `${wide.length} wide, ${wide.filter((x) => !x).length} not focusable/labelled`);
  await shot('f2-narrow-' + name);
}
await size(1280, 900);
await go(`/detail?${E}&view=a`);
await js(`document.querySelector('tbody a.rec').focus()`); await key('Enter'); await sleep(600);
check('keyboard', 'explorer: Enter opens record, focus moves to it', await js(`document.activeElement.id==='pt'`), await js(`document.activeElement.textContent.slice(0,40)`));
await key('Escape'); await sleep(400);
check('keyboard', 'explorer: Esc closes, focus back on row', await js(`document.activeElement.matches('a.rec')`), await js(`document.activeElement.tagName`));
await js(`[...document.querySelectorAll('[data-p]')].find(b=>b.textContent.includes('Next')).focus()`); await key('Enter'); await sleep(500);
check('keyboard', 'explorer: focus kept after changing page', await js(`document.activeElement!==document.body`), await js(`document.activeElement.tagName+' '+document.activeElement.textContent.slice(0,20)`));
for (const [name, p] of [['overview', `/overview?${E}`], ['view A', `/diagnostic-a?${E}`]]) {
  await go(p); await js(`document.querySelector('#active button').focus()`); await key('Enter'); await sleep(600);
  check('keyboard', `${name}: focus kept after removing a filter chip`, await js(`document.activeElement!==document.body`), await js(`document.activeElement.tagName+' '+(document.activeElement.id||'')`));
}
await go(`/overview?${E}`); await shot('f1-desktop-overview');
await go(`/detail?${E}&view=a&id=sputnik`); await shot('f1-desktop-detail');
check('console', 'no uncaught JavaScript errors', errors.length === 0, errors.slice(0, 2).join(' | ') || 'none');

for (const r of log) console.log(`${r.ok ? 'PASS' : 'FAIL'} | ${r.area} | ${r.name} | ${r.seen}`);
console.log(`\n${log.filter((r) => r.ok).length}/${log.length} passed`);
fs.writeFileSync(new URL('./last-run.txt', import.meta.url), log.map((r) => `${r.ok ? 'PASS' : 'FAIL'} | ${r.area} | ${r.name} | ${r.seen}`).join('\n') + `\n${log.filter((r) => r.ok).length}/${log.length} passed\n`);
chrome.kill(); process.exit(0);
