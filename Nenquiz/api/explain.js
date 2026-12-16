// POST /api/explain — asks Groq for a short explanation of a quiz answer.
// The key lives only in the Vercel env var GROQ_API_KEY; the browser never sees it.

import { professorGuide, historySources, sourceBlock, centuryRule, n8nProfessor } from './_professor.js';
import { kpiTable } from './ask.js';
import { overLimit, TOO_MANY } from './_limit.js';

// Best first; only models this key can use are tried (see candidateModels).
const MODELS = [process.env.GROQ_MODEL, 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'moonshotai/kimi-k2-instruct',
  'meta-llama/llama-4-maverick-17b-128e-instruct', 'qwen/qwen3-32b', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'].filter(Boolean);
const ALLOWED_HOSTS = ['nenquiz-history.vercel.app', 'localhost', '127.0.0.1'];

const clean = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Use POST' }); }

  // Only answer requests coming from this site's own pages.
  const origin = req.headers.origin || req.headers.referer || '';
  let host = '';
  try { host = new URL(origin).hostname; } catch { host = ''; }
  const sameDeployment = host.endsWith('.vercel.app') && host.startsWith('nenquiz-history');
  if (!ALLOWED_HOSTS.includes(host) && !sameDeployment) return res.status(403).json({ error: 'Not allowed' });
  if (await overLimit(req, 'explain', 30)) return res.status(429).json(TOO_MANY);

  if (!process.env.GROQ_API_KEY) return res.status(503).json({ error: 'Explanations are not configured' });

  const body = typeof req.body === 'string' ? safeJson(req.body) : (req.body || {});
  const question = clean(body.question, 300);
  const options = Array.isArray(body.options) ? body.options.slice(0, 4).map((o) => clean(o, 120)) : [];
  const correct = clean(body.correct, 120);
  const chosen = clean(body.chosen, 120);
  const fact = clean(body.fact, 600);
  if (!question || options.length !== 4 || !options.includes(correct) || !fact) {
    return res.status(400).json({ error: 'Missing question data' });
  }

  const wasRight = chosen === correct;
  const short = body.detail === 'short';
  const guide = await professorGuide();
  const sources = await historySources({ key: clean(body.key, 80), question, correct, fact });
  const system = `${guide}\n\n## This reply\n` +
    (short
      ? 'In ONE sentence of at most 18 words, say why the correct answer is right. Skip rule C1. '
      : 'Write 3 or 4 bullet points, one per line, each starting with "- " and at most 18 words: why the correct answer is right' +
        (wasRight ? '' : ', why their choice is wrong') + '. The last bullet is the "How to improve:" advice. No introduction or closing line. ') +
    'Plain text, no headings or bold. State facts directly; never mention "the reference fact" or "the source text".';
  const messages = [
    { role: 'system', content: system },
    {
      role: 'user',
      content:
        `Question: ${question}\nOptions: ${options.join(' | ')}\nCorrect answer: ${correct}\n` +
        `Player chose: ${chosen || '(no answer)'} (${wasRight ? 'correct' : 'wrong'})\nReference fact: ${fact}\n${sourceBlock(sources)}${centuryRule(body.key, options)}` +
        (short ? '' : `\nPlayer figures this session:\n${kpiTable(body.stats)}`),
    },
  ];

  let n8nSkipped; // why the n8n agent was not used (no addresses or secrets in it)
  if (!short) {
    const viaN8n = await n8nProfessor(messages[1].content);
    n8nSkipped = viaN8n.why;
    if (viaN8n.text) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ explanation: viaN8n.text, via: 'n8n', sources: sources.map(({ title, url }) => ({ title, url })) });
    }
  }

  const auth = { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' };
  const tried = [];
  let models = await candidateModels(auth);
  // For the instant one-liner, try the fast model first.
  if (short) models = [...new Set(['openai/gpt-oss-20b', ...models])];
  for (const model of models) {
    try {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST', headers: auth,
        body: JSON.stringify({ model, messages, temperature: 0.3, max_tokens: 900, ...(model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}) }),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        tried.push(`${model}: ${r.status} ${clean(err?.error?.code || err?.error?.type || '', 40)}`.trim());
        if (r.status === 401 || r.status === 403) break; // key problem: other models won't help
        continue; // 429 included: Groq rate limits are per model, so the next model can still answer
      }
      const data = await r.json();
      const raw = stripThinking(data?.choices?.[0]?.message?.content || '');
      // keep line breaks so the bullet points survive
      const text = raw.split('\n').map((l) => clean(l.replace(/\*\*/g, ''), 300)).filter(Boolean).join('\n').slice(0, 700);
      if (!text) { tried.push(`${model}: empty`); continue; }
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ explanation: text, model, n8nSkipped, sources: sources.map(({ title, url }) => ({ title, url })) });
    } catch (e) {
      tried.push(`${model}: network`);
    }
  }
  return res.status(502).json({ error: 'No explanation available right now', tried });
}

// Preferred models first, then whatever chat model this key can use.
async function candidateModels(auth) {
  let available = [];
  try {
    const r = await fetch('https://api.groq.com/openai/v1/models', { headers: auth });
    if (r.ok) available = ((await r.json()).data || []).filter((m) => m.active !== false).map((m) => m.id);
  } catch { /* fall back to the preferred list */ }
  if (!available.length) return MODELS;
  const chat = available.filter((id) => !/whisper|tts|guard|embed|playai|orpheus|prompt-guard|compound|allam/i.test(id));
  const preferred = MODELS.filter((m) => chat.includes(m));
  return (preferred.length ? preferred : chat).slice(0, 4);
}

function stripThinking(s) { return s.replace(/<think>[\s\S]*?<\/think>/g, ''); }

function safeJson(s) { try { return JSON.parse(s); } catch { return {}; } }
