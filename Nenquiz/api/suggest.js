// "AI proposes, you approve".
// GET  /api/suggest[?limit=10] — checks the rule; if met, asks Groq to choose one action and write a draft. Runs nothing.
// POST /api/suggest            — records Approve or Reject (with name and time). Only Approve runs the action,
//                                using the same code as the email, Trello and GitHub forms.
import { overLimit, TOO_MANY } from './_limit.js';
import sendEmail from './send-email.js';
import trello from './trello.js';
import github from './github.js';

const HOSTS = ['nenquiz-history.vercel.app', 'localhost', '127.0.0.1'];
// Share of chronology questions asking "most recently", 4 Dec 2026 snapshot of the synthetic bank.
const MEASURED = { 1: 18.0, 2: 56.0, 3: 73.0 };
const NAMES = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
const DEFAULT_LIMIT = 10;
const ACTIONS = {
  email: 'email the question-bank owner a short summary',
  task: 'create a Trello task for the team',
  issue: 'open a GitHub issue asking for a technical investigation',
};
const txt = (v, max) => (typeof v === 'string' ? v.replace(/\r/g, '').trim().slice(0, max) : '');
const rpc = (fn, args) => fetch(`${process.env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
  method: 'POST',
  headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(args),
});

async function checkRule(limit) {
  const r = await rpc('bank_target_read', {});
  if (!r.ok) throw new Error('Could not read the targets');
  const levels = (await r.json()).map((t) => ({ level: NAMES[t.level], measured: MEASURED[t.level], target: Number(t.target_pct), gap: +(MEASURED[t.level] - t.target_pct).toFixed(1) }));
  const breaches = levels.filter((l) => Math.abs(l.gap) > limit);
  return {
    rule: `Attention is needed when the share of chronology questions asking "most recently" is more than ${limit} points above or below its target at any level.`,
    limit, met: breaches.length > 0, levels, breaches,
  };
}
const summary = (c) => c.levels.map((l) => `${l.level}: ${l.measured.toFixed(1)}% vs target ${l.target.toFixed(1)}% (${l.gap > 0 ? '+' : ''}${l.gap.toFixed(1)} pts)`).join('; ');

async function propose(check) {
  const system = `You help the owner of a quiz question bank. A rule was triggered. Choose exactly ONE action from this list: ${Object.entries(ACTIONS).map(([k, v]) => `"${k}" (${v})`).join(', ')}.
Never propose changing data or targets, and never rewriting the live bank: the current decision is to keep it and test on a copy first. Say for each level whether it is above or below target, exactly as given. Write gaps in "points", not %. Ask to investigate or test on a copy, never to adjust the questions. Use only the figures given. Mark any cause as a hypothesis. The data is synthetic.
Reply with JSON only: {"action": "email|task|issue", "why": "one sentence on why this action", "title": "under 90 characters", "draft": "under 90 words, plain text, ending with one thing to check"}`;
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'openai/gpt-oss-20b', temperature: 0.3, reasoning_effort: 'low', max_completion_tokens: 1200, response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: `Rule: ${check.rule}\nAll levels: ${summary(check)}\nLevels breaking the rule: ${check.breaches.map((b) => `${b.level} is ${Math.abs(b.gap)} points ${b.gap > 0 ? 'ABOVE its target (too many)' : 'BELOW its target (too few)'}`).join('; ')}` }] }),
  });
  if (!r.ok) throw new Error(r.status === 429 ? 'The free Groq limit was reached' : 'Groq could not answer');
  const p = JSON.parse((await r.json()).choices?.[0]?.message?.content || '{}');
  if (!ACTIONS[p.action] || !txt(p.title, 90) || !txt(p.draft, 900)) throw new Error('Groq did not return a usable proposal');
  return { action: p.action, label: ACTIONS[p.action], why: txt(p.why, 300), title: txt(p.title, 90), draft: txt(p.draft, 900), requestId: `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` };
}

// Run an existing action handler in-process and capture its answer.
async function run(handler, req, body) {
  let status = 200, data = {};
  const res = { setHeader() {}, status(s) { status = s; return this; }, json(d) { data = d; return this; } };
  await handler({ method: 'POST', headers: req.headers, body }, res);
  return { ok: status === 200, data };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  const given = req.method === 'GET' ? new URL(req.url, 'http://x').searchParams.get('limit') : b.limit;
  const wanted = Number(given);
  // A limit that is given but not a number from 1 to 100 is refused, not silently replaced (S1, GitHub #5).
  if (given !== null && given !== undefined && given !== '' && !(Number.isFinite(wanted) && wanted > 0 && wanted <= 100)) return res.status(400).json({ error: 'limit must be a number from 1 to 100' });
  const limit = given === null || given === undefined || given === '' ? DEFAULT_LIMIT : wanted;

  if (req.method === 'GET') {
    if (await overLimit(req, 'suggest', 10)) return res.status(429).json(TOO_MANY);
    try {
      const check = await checkRule(limit);
      if (!check.met) return res.status(200).json({ ...check, proposal: null });
      return res.status(200).json({ ...check, proposal: await propose(check) });
    } catch (e) { return res.status(502).json({ error: e.message }); }
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Use GET or POST' }); }

  let host = '';
  try { host = new URL(req.headers.origin || req.headers.referer || '').hostname; } catch { host = ''; }
  if (!HOSTS.includes(host) && !(host.endsWith('.vercel.app') && host.startsWith('nenquiz-history'))) return res.status(403).json({ error: 'Not allowed' });
  if (!process.env.EDIT_PASSCODE || b.passcode !== process.env.EDIT_PASSCODE) return res.status(401).json({ error: 'Wrong passcode. Nothing was recorded or run.' });
  const approver = txt(b.approver, 60), title = txt(b.title, 90), draft = txt(b.draft, 900), requestId = txt(b.requestId, 40);
  if (!approver || !title || !draft || !requestId || !ACTIONS[b.action] || !['approved', 'rejected'].includes(b.decision)) return res.status(400).json({ error: 'Name and proposal are required. Nothing was run.' });

  try {
    const check = await checkRule(limit);
    // Record the decision first: a repeated click or a lost record can then never run an action twice or unlogged.
    const saved = await rpc('ai_approval_add', { p_request: requestId, p_approver: approver, p_decision: b.decision, p_action: b.action, p_title: title, p_draft: draft,
      p_rule: summary(check), p_result: b.decision === 'rejected' ? 'Rejected: nothing was run' : 'Approved: running' });
    if (!saved.ok) return res.status(saved.status === 409 ? 409 : 502).json({ error: saved.status === 409 ? 'This suggestion was already decided. Nothing was run again.' : 'Could not save the decision. Nothing was run.' });
    const record = await saved.json();
    if (b.decision === 'rejected') return res.status(200).json({ record });

    const body = `${draft}\n\nRule figures: ${summary(check)}\nProposed by AI, approved by ${approver}.\nhttps://nenquiz-history.vercel.app/overview`;
    const out = b.action === 'email' ? await run(sendEmail, req, { subject: title, body, passcode: b.passcode, confirmed: true })
      : b.action === 'task' ? await run(trello, req, { title, description: body, requestId, passcode: b.passcode, confirmed: true })
        : await run(github, req, { title, body, requestId, passcode: b.passcode, confirmed: true });
    const result = out.ok
      ? (b.action === 'email' ? `Email accepted by Resend, id ${out.data.id}` : b.action === 'task' ? `Trello card ${out.data.url}` : `GitHub issue ${out.data.url}`)
      : `Action failed: ${out.data.error || 'unknown error'}`;
    await rpc('ai_approval_result', { p_request: requestId, p_result: result });
    return res.status(out.ok ? 200 : 502).json({ record: { ...record, result }, ...(out.ok ? {} : { error: result }) });
  } catch {
    return res.status(504).json({ error: 'No answer. Check where the action would arrive before trying again.' });
  }
}
