// POST /api/send-email — sends ONE reviewed message through Resend.
// Key, sender and recipient live only in Vercel env vars (RESEND_API_KEY, RESEND_FROM, RESEND_TO).
// The browser cannot choose the recipient; the test sender may only deliver to the Resend account owner anyway.
const ALLOWED_HOSTS = ['nenquiz-history.vercel.app', 'localhost', '127.0.0.1'];
const text = (v, max) => (typeof v === 'string' ? v.replace(/\r/g, '').trim().slice(0, max) : '');

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Use POST' }); }
  const origin = req.headers.origin || req.headers.referer || '';
  let host = '';
  try { host = new URL(origin).hostname; } catch { host = ''; }
  if (!ALLOWED_HOSTS.includes(host) && !(host.endsWith('.vercel.app') && host.startsWith('nenquiz-history'))) return res.status(403).json({ error: 'Not allowed' });

  const { RESEND_API_KEY, RESEND_FROM, RESEND_TO } = process.env;
  if (!RESEND_API_KEY || !RESEND_FROM || !RESEND_TO) return res.status(503).json({ error: 'Email is not configured' });

  const body = typeof req.body === 'string' ? safeJson(req.body) : (req.body || {});
  if (!process.env.EDIT_PASSCODE || body.passcode !== process.env.EDIT_PASSCODE) return res.status(401).json({ error: 'Wrong passcode — nothing was sent' });
  if (body.confirmed !== true) return res.status(400).json({ error: 'Not confirmed — nothing was sent' });
  const subject = text(body.subject, 150).replace(/\n/g, ' ');
  const message = text(body.body, 3000);
  if (!subject || !message) return res.status(400).json({ error: 'Subject and body are required' });

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: RESEND_FROM, to: [RESEND_TO], subject, text: message }),
    });
    const data = await r.json().catch(() => ({}));
    res.setHeader('Cache-Control', 'no-store');
    if (!r.ok) return res.status(502).json({ error: 'Resend refused the message', status: r.status, detail: text(data.message || data.name || '', 200) });
    return res.status(200).json({ id: data.id, status: 'accepted by Resend' });
  } catch {
    // Uncertain: the request may or may not have reached Resend. Check the Resend dashboard before retrying.
    return res.status(504).json({ error: 'No answer from Resend — check the Resend Emails list before trying again' });
  }
}
function safeJson(s) { try { return JSON.parse(s); } catch { return {}; } }
