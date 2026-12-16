// POST /api/explain-figure — explains the overview's lead figure with Groq.
// The browser sends only the filters; the server calculates the figures itself. The key stays in GROQ_API_KEY.
import { readFileSync } from 'node:fs';
import { overLimit, TOO_MANY } from './_limit.js';

const DATA = JSON.parse(readFileSync(new URL('../overview-data.json', import.meta.url), 'utf8'));
const ERAS = ['Ancient (before 500)', 'Medieval (500–1499)', 'Early modern (1500–1799)', 'Modern (1800+)'];
const DIF = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
const HOSTS = ['nenquiz-history.vercel.app', 'localhost', '127.0.0.1'];
const INSTRUCTION = 'You explain dashboard figures to a business reader. Use only the figures provided and keep their units. In up to three sentences, describe what changed and suggest one possible reason, clearly labelled as a hypothesis. End with one thing the reader could check.';

export function figures(era, dif) {
  const rows = DATA.timeline.map(([c, e, d, events, n]) => ({ c, e, d, events, n }));
  const share = (d) => {
    const all = rows.filter((r) => !d || r.d === d);
    const total = all.reduce((t, r) => t + r.n, 0);
    const part = all.filter((r) => r.e === era).reduce((t, r) => t + r.n, 0);
    return { pct: +(100 * part / total).toFixed(1), part, total };
  };
  // events per century repeat on each difficulty row, so count each century once
  const perCentury = new Map(rows.map((r) => [`${r.c}|${r.e}`, r]));
  const events = [...perCentury.values()];
  const inEra = events.filter((r) => r.e === era).reduce((t, r) => t + r.events, 0);
  const allEvents = events.reduce((t, r) => t + r.events, 0);
  const now = share(dif);
  const base = dif
    ? { label: 'Same period, all difficulty levels together', ...share(0), unit: 'mentions' }
    : { label: 'Share of the events in the bank that belong to this period', pct: +(100 * inEra / allEvents).toFixed(1), part: inEra, total: allEvents, unit: 'events' };
  return {
    metric: `Share of history-question event mentions in the period ${era}`,
    filters: { period: era, difficulty: dif ? DIF[dif] : 'All levels' },
    value: { label: 'Selected view', ...now, unit: 'mentions' },
    comparison: base,
    differenceInPoints: +(now.pct - base.pct).toFixed(1),
    howToRead: dif
      ? `Among ${DIF[dif]} questions, ${now.pct}% of event mentions are from this period; across all levels it is ${base.pct}%. This says which periods those questions name. It does not say how many ${DIF[dif]} questions exist.`
      : `${now.pct}% of event mentions are from this period, while ${base.pct}% of the events in the bank are. This says how often those events are reused, relative to their number.`,
    note: 'One snapshot only (4 Dec 2026): nothing changed over time and there was no update; the difference is between two groups. The questions are synthetic, made by a generator. No player answers exist.',
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Use POST' }); }
  let host = '';
  try { host = new URL(req.headers.origin || req.headers.referer || '').hostname; } catch { host = ''; }
  if (!HOSTS.includes(host) && !(host.endsWith('.vercel.app') && host.startsWith('nenquiz-history'))) return res.status(403).json({ error: 'Not allowed' });
  if (await overLimit(req, 'figure', 10)) return res.status(429).json(TOO_MANY);
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  const era = ERAS.includes(b.era) ? b.era : 'Modern (1800+)';
  const dif = [1, 2, 3].includes(+b.difficulty) ? +b.difficulty : 0;
  if (!process.env.GROQ_API_KEY) return res.status(503).json({ error: 'Explanations are not configured' });
  const f = figures(era, dif);
  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'openai/gpt-oss-20b', temperature: 0.2, reasoning_effort: 'low', max_completion_tokens: 900,
        messages: [{ role: 'system', content: INSTRUCTION + ' Here "what changed" means the difference between the selected view and the comparison, not a change over time. Follow the howToRead and note fields and do not mention events or updates that are not in the figures. Write exactly three sentences in total: 1) the figures and difference, 2) one reason starting with "Hypothesis:", 3) the thing to check.' }, { role: 'user', content: JSON.stringify(f) }] }),
    });
    if (!r.ok) return res.status(502).json({ error: r.status === 429 ? 'The free Groq limit was reached. Try again in a minute.' : 'Groq could not answer right now', figures: f });
    const text = ((await r.json()).choices?.[0]?.message?.content || '').replace(/\*\*/g, '').trim().slice(0, 900);
    if (!text) return res.status(502).json({ error: 'Groq returned an empty answer. Try again.', figures: f });
    return res.status(200).json({ explanation: text, figures: f, model: 'openai/gpt-oss-20b' });
  } catch {
    return res.status(504).json({ error: 'Could not reach Groq. Try again.', figures: f });
  }
}
