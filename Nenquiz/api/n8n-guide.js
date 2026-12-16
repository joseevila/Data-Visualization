// POST /api/n8n-guide — sends a lab record to the n8n agent, which reads guide/record-guide.md, routes on the
// status and saves the outcome in Supabase. Only the saved row ID comes back; the page reads the row separately.
import { LAB_RECORDS } from './_records.js';
const HOSTS = ['nenquiz-history.vercel.app', 'localhost', '127.0.0.1'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ records: LAB_RECORDS });
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Use GET or POST' }); }
  let host = '';
  try { host = new URL(req.headers.origin || req.headers.referer || '').hostname; } catch { host = ''; }
  if (!HOSTS.includes(host) && !(host.endsWith('.vercel.app') && host.startsWith('nenquiz-history'))) return res.status(403).json({ error: 'Not allowed' });
  const url = (process.env.N8N_WEBHOOK_URL || '').trim(), secret = (process.env.N8N_WEBHOOK_SECRET || '').trim();
  if (!url || !secret) return res.status(503).json({ error: 'The n8n connection is not configured' });
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  if (!process.env.EDIT_PASSCODE || b.passcode !== process.env.EDIT_PASSCODE) return res.status(401).json({ error: 'Wrong passcode — nothing was checked or saved' });
  const record = LAB_RECORDS.find((r) => r.id === b.id);
  if (!record) return res.status(400).json({ error: 'Unknown record' });
  const requestId = `guide-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Webhook-Secret': secret },
      body: JSON.stringify({ route: 'guide', record, requestId }), signal: AbortSignal.timeout(45000) });
    if (!r.ok) return res.status(502).json({ error: r.status === 404 ? 'The n8n workflow is not published' : `n8n answered with status ${r.status}: open the execution to see which node failed` });
    const d = await r.json().catch(() => ({}));
    if (!/^[0-9a-f-]{36}$/.test(d.savedId || '')) return res.status(502).json({ error: `Nothing was saved: ${String(d.error || 'n8n returned no row ID').slice(0, 200)}` });
    return res.status(200).json({ savedId: d.savedId, requestId });
  } catch (e) {
    return res.status(504).json({ error: e?.name === 'TimeoutError' ? 'No answer from n8n in time — check the saved list before retrying' : 'The request could not be sent' });
  }
}
