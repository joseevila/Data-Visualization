// POST /api/study-plan — after the test, the n8n Plan Agent turns this session's results into three study points.
import { sameSite, callN8n } from './_n8n.js';
import { overLimit, TOO_MANY } from './_limit.js';
const clean = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Use POST' }); }
  if (!sameSite(req)) return res.status(403).json({ error: 'Not allowed' });
  if (await overLimit(req, 'plan', 5)) return res.status(429).json(TOO_MANY);
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  const answers = (Array.isArray(b.answers) ? b.answers : []).slice(0, 15).filter((a) => [1, 2, 3].includes(a?.d));
  if (!answers.length) return res.status(400).json({ error: 'No test results to plan from' });
  const levels = ['Easy', 'Medium', 'Hard'].map((name, i) => {
    const r = answers.filter((a) => a.d === i + 1);
    return `${name}: ${r.filter((a) => a.ok).length} of ${r.length} correct`;
  });
  const missed = answers.filter((a) => !a.ok).slice(0, 8).map((a) => `- ${clean(a.q, 200)} Correct answer: ${clean(a.right, 120)}. Fact: ${clean(a.fact, 250)}`);
  const selection = `Results by level:\n${levels.join('\n')}\nMissed questions (the correct answers are final; copy them exactly and never work out a century yourself):\n${missed.join('\n') || 'none'}`;
  const { data, error } = await callN8n({ route: 'plan', selection });
  if (error) return res.status(502).json({ error });
  if (!(data.steps || []).some((s) => String(s.result).includes('professor guide'))) return res.status(502).json({ error: 'No plan: the guide was not read' });
  const plan = String(data.output || '').split('\n').map((l) => l.replace(/\*\*/g, '').replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean).slice(0, 4);
  if (!plan.length) return res.status(502).json({ error: 'The agent returned no plan' });
  return res.status(200).json({ plan });
}
