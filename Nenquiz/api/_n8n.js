// Shared: same-site check and one call to the n8n webhook. The address and secret stay on the server.
const HOSTS = ['nenquiz-history.vercel.app', 'localhost', '127.0.0.1'];

export function sameSite(req) {
  let host = '';
  try { host = new URL(req.headers.origin || req.headers.referer || '').hostname; } catch { host = ''; }
  return HOSTS.includes(host) || (host.endsWith('.vercel.app') && host.startsWith('nenquiz-history'));
}

export async function callN8n(body) {
  const url = (process.env.N8N_WEBHOOK_URL || '').trim(), secret = (process.env.N8N_WEBHOOK_SECRET || '').trim();
  if (!url || !secret) return { error: 'The n8n connection is not configured' };
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Webhook-Secret': secret },
      body: JSON.stringify(body), signal: AbortSignal.timeout(45000) });
    if (!r.ok) return { error: r.status === 404 ? 'The n8n workflow is not published' : `n8n answered with status ${r.status}: open the execution` };
    return { data: await r.json().catch(() => ({})) };
  } catch (e) { return { error: e?.name === 'TimeoutError' ? 'No answer from n8n in time' : 'The request could not be sent' }; }
}
