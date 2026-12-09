// Shared by /api/explain and /api/ask: reads the professor guide file and fetches matching text from Wikipedia.
import { readFile } from 'node:fs/promises';
import path from 'node:path';

// Country questions already use data checked against World Bank, Wikidata, ISO 4217 and UN M49.
const COUNTRY_KEYS = /^(cap|capof|cur|cont|area|lat):/;
const STOP = new Set('the a an of in on at to and or is was were are which what who when where did does do first by for from with that this these his her its their year happened'.split(' '));
const words = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]+/g)?.map((w) => (w.length > 3 ? w.replace(/s$/, '') : w)) || [];

export async function professorGuide() {
  return readFile(path.join(process.cwd(), 'guide', 'professor-guide.md'), 'utf8');
}

// Returns up to 2 Wikipedia introductions that really are about the question; [] when nothing matches.
export async function historySources({ key, question, correct, fact }) {
  if (COUNTRY_KEYS.test(key || '')) return [];
  const topic = [...new Set(words(`${fact} ${correct}`).filter((w) => !STOP.has(w) && w.length > 2))];
  const url = 'https://en.wikipedia.org/w/api.php?' + new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrsearch: topic.slice(0, 10).join(' OR '), gsrlimit: '6',
    prop: 'extracts', exintro: '1', explaintext: '1', exlimit: 'max',
  });
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'NenQuizStudyApp/1.0 (educational quiz)' }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return [];
    const pages = Object.values((await r.json()).query?.pages || {});
    const asked = new Set(words(`${question} ${correct} ${fact}`).filter((w) => !STOP.has(w) && w.length > 2));
    return pages
      .map((p) => {
        const title = words(p.title).filter((w) => !STOP.has(w));
        // filter: the article title's important words must appear in the question, answer or fact (one may miss in long titles)
        const missing = title.filter((w) => !asked.has(w)).length;
        const match = title.length > 0 && missing <= (title.length >= 4 ? 1 : 0);
        return { title: p.title, match, score: title.length, text: String(p.extract || '').slice(0, 2500),
          url: `https://en.wikipedia.org/?curid=${p.pageid}` };
      })
      .filter((p) => p.match && p.text)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map(({ title, text, url }) => ({ title, text, url }));
  } catch { return []; }
}

// The model gets century boundaries wrong (it put the year 800 in the 9th century), so state them for it.
export function centuryRule(key, options) {
  if (!/^cent:/.test(key || '')) return '';
  const ranges = options.map((o) => [o, parseInt(o, 10)]).filter(([, n]) => n > 0)
    .map(([o, n]) => (/BC/.test(o) ? `${o} = ${n * 100} BC to ${(n - 1) * 100 + 1} BC` : `${o} = years ${(n - 1) * 100 + 1} to ${n * 100}`));
  return `\nCentury ranges (exact): ${ranges.join('; ')}. A year ending in 00 closes its century. Use only these ranges.`;
}

export const sourceBlock = (sources) => (sources.length
  ? sources.map((s) => `Source text (Wikipedia, "${s.title}"): ${s.text.replace(/\s+/g, ' ')}`).join('\n')
  : 'Source text: none. Use the reference fact only.');

// Asks the n8n professor agent. Returns { why } instead of { text } when n8n is off, unpublished or did not read the guide,
// so the quiz keeps working with the direct tutor.
export async function n8nProfessor(selection) {
  const base = (process.env.N8N_WEBHOOK_URL || '').trim(), secret = (process.env.N8N_WEBHOOK_SECRET || '').trim();
  if (!base || !secret) return { why: 'not configured' };
  try {
    const r = await fetch(base, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Webhook-Secret': secret },
      body: JSON.stringify({ route: 'professor', selection }), signal: AbortSignal.timeout(20000) });
    if (!r.ok) return { why: `n8n status ${r.status}` };
    const d = await r.json();
    const results = (d.steps || []).map((s) => String(s.result));
    if (!results.some((t) => t.includes('professor guide'))) return { why: 'the guide was not read' };
    const text = String(d.output || '').split('\n').map((l) => l.replace(/\*\*/g, '').trim()).filter(Boolean).join('\n').slice(0, 700);
    return text.startsWith('-') ? { text } : { why: 'the reply was not bullet points' };
  } catch (e) { return { why: e?.name === 'TimeoutError' ? 'no answer in time' : 'unreadable reply' }; }
}
