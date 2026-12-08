// POST /api/n8n-guide — sends the selected history event to the n8n AI Agent, which reads guide/record-guide.md
// with a tool and applies its rules. The webhook address and secret stay on the server.
import { readFileSync } from 'node:fs';

const DATA = JSON.parse(readFileSync(new URL('../diagnostic-data.json', import.meta.url), 'utf8'));
const HOSTS = ['nenquiz-history.vercel.app', 'localhost', '127.0.0.1'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Use POST' }); }
  let host = '';
  try { host = new URL(req.headers.origin || req.headers.referer || '').hostname; } catch { host = ''; }
  if (!HOSTS.includes(host) && !(host.endsWith('.vercel.app') && host.startsWith('nenquiz-history'))) return res.status(403).json({ error: 'Not allowed' });
  const base = (process.env.N8N_WEBHOOK_URL || '').trim(), secret = (process.env.N8N_WEBHOOK_SECRET || '').trim();
  if (!base || !secret) return res.status(503).json({ error: 'The n8n connection is not configured' });
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  const row = DATA.events.find((e) => e[0] === b.id);
  if (!row) return res.status(400).json({ error: 'Unknown record' });
  const record = { id: row[0], description: row[1], year: row[2], fame_tier: row[3] };
  const requestId = `guide-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const url = base.replace(/\/[^/]+$/, '/nenquiz-guide');
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Webhook-Secret': secret },
      body: JSON.stringify({ record, requestId }), signal: AbortSignal.timeout(45000) });
    if (!r.ok) return res.status(502).json({ error: r.status === 404 ? 'n8n has no published webhook with the path nenquiz-guide' : `n8n answered with status ${r.status}: open the execution to see which node failed`, record, requestId });
    const d = await r.json().catch(() => ({}));
    // Only trust an assessment when the execution shows the guide was actually read.
    const guideText = String(d.guideText || '');
    if (!guideText.includes('R1')) return res.status(502).json({ error: 'Assessment unavailable: the guide was not read in this run', record, requestId });
    let a = {};
    try { a = JSON.parse(String(d.output).match(/\{[\s\S]*\}/)[0]); } catch { return res.status(502).json({ error: 'The agent did not return a readable result', record, requestId }); }
    const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').slice(0, 300);
    const rule = (guideText.replace(/\\n/g, '\n').match(/A record is complete only when[^\n"]*/) || [''])[0];
    return res.status(200).json({ record, requestId, ruleId: clean(a.ruleId), result: clean(a.result), evidence: clean(a.evidence), ruleRead: clean(rule) });
  } catch (e) {
    return res.status(504).json({ error: e?.name === 'TimeoutError' ? 'No answer from n8n in time' : 'The request could not be sent', record, requestId });
  }
}
