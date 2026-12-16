// POST /api/n8n-test — sends a project name to an n8n webhook and returns its greeting.
// N8N_WEBHOOK_URL (production URL) and N8N_WEBHOOK_SECRET live only in Vercel env vars.
const HOSTS = ['nenquiz-history.vercel.app', 'localhost', '127.0.0.1'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Use POST' }); }
  let host = '';
  try { host = new URL(req.headers.origin || req.headers.referer || '').hostname; } catch { host = ''; }
  if (!HOSTS.includes(host) && !(host.endsWith('.vercel.app') && host.startsWith('nenquiz-history'))) return res.status(403).json({ error: 'Not allowed' });
  const url = (process.env.N8N_WEBHOOK_URL || process.env.n8n_webhook_url || '').trim(), secret = (process.env.N8N_WEBHOOK_SECRET || process.env.n8n_webhook_secret || '').trim();
  if (!url || !secret) return res.status(503).json({ error: 'The n8n connection is not configured yet' });
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  if (!process.env.EDIT_PASSCODE || b.passcode !== process.env.EDIT_PASSCODE) return res.status(401).json({ error: 'Wrong passcode — n8n was not called' });
  const projectName = typeof b.projectName === 'string' ? b.projectName.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  if (!projectName) return res.status(400).json({ error: 'Type a project name' });
  // The request ID is how one click is matched to one n8n execution.
  const requestId = `click-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Webhook-Secret': secret },
      body: JSON.stringify({ projectName, requestId }),
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) {
      const why = r.status === 404 ? 'n8n has no active production webhook at that address: publish the workflow and use the Production URL'
        : r.status === 401 || r.status === 403 ? 'n8n rejected the secret: the header must be X-Webhook-Secret with the same value'
          : `n8n answered with status ${r.status}: open the execution to see which node failed`;
      return res.status(502).json({ error: why, requestId });
    }
    const d = await r.json().catch(() => ({}));
    if (typeof d.message !== 'string' || !d.message) return res.status(502).json({ error: 'n8n answered without a "message" field: check the Respond to Webhook node', requestId });
    return res.status(200).json({ message: d.message.slice(0, 400), requestId, projectName });
  } catch (e) {
    if (e?.name === 'TimeoutError') return res.status(504).json({ error: 'No answer from n8n in time', requestId });
    // Explain the problem without ever echoing the address or the secret.
    let why = `the request could not be sent (${e?.cause?.code || e?.name || 'unknown'})`;
    if (!/^https:\/\/\S+$/.test(url)) why = 'N8N_WEBHOOK_URL is not a plain https:// address (check for quotes, spaces or "POST " in front)';
    else if (/[^\x21-\x7e]/.test(secret)) why = 'N8N_WEBHOOK_SECRET contains spaces, line breaks or unusual characters';
    return res.status(502).json({ error: why, requestId });
  }
}
