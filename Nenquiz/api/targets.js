// GET /api/targets — reads the "most recently" targets from Supabase (gumbel_quiz.bank_target).
// POST /api/targets — saves one target change (checked: passcode, editor name, validation, expected revision).
// The editor's name is stored in gumbel_quiz.bank_target_log.changed_by, so every change records who made it.
// SUPABASE_SERVICE_ROLE_KEY and EDIT_PASSCODE live only in Vercel env vars; the browser never sees them.
const ALLOWED_HOSTS = ['nenquiz-history.vercel.app', 'localhost', '127.0.0.1'];
const txt = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const origin = req.headers.origin || req.headers.referer || '';
  let host = '';
  try { host = new URL(origin).hostname; } catch { host = ''; }
  const okHost = ALLOWED_HOSTS.includes(host) || (host.endsWith('.vercel.app') && host.startsWith('nenquiz-history'));
  if (req.method === 'POST' && !okHost) return res.status(403).json({ error: 'Not allowed' });

  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, EDIT_PASSCODE } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return res.status(503).json({ error: 'Targets are not configured' });
  const call = (fn, args) => fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });

  if (req.method === 'GET') {
    const r = await call('bank_target_read', {}).catch(() => null);
    if (!r || !r.ok) return res.status(502).json({ error: 'Could not read targets' });
    return res.status(200).json({ targets: await r.json(), source: 'supabase gumbel_quiz.bank_target' });
  }

  if (req.method === 'POST') {
    if (!EDIT_PASSCODE) return res.status(503).json({ error: 'Editing is not configured' });
    const body = typeof req.body === 'string' ? safe(req.body) : (req.body || {});
    if (body.passcode !== EDIT_PASSCODE) return res.status(401).json({ error: 'Wrong passcode' });
    if (body.confirmed !== true) return res.status(400).json({ error: 'Not confirmed — nothing was saved' });
    // Number('') and Number(null) are 0, a valid target: refuse blanks before converting (S1, GitHub #5).
    if (body.value === null || body.value === undefined || String(body.value).trim() === '') return res.status(400).json({ error: 'Enter a target from 0 to 100' });
    const level = Number(body.level), value = Number(body.value), rev = Number(body.expectedRevision);
    if (![1, 2, 3].includes(level) || !Number.isFinite(value) || !Number.isInteger(rev)) return res.status(400).json({ error: 'Invalid input' });
    const editor = txt(body.editor, 60);
    if (editor.length < 2) return res.status(400).json({ error: 'Give your name (2 to 60 characters) — it is stored with the change' });
    const r = await call('bank_target_save', { p_level: level, p_new: value, p_expected_revision: rev, p_reason: txt(body.reason, 500), p_changed_by: editor }).catch(() => null);
    if (!r) return res.status(504).json({ error: 'No answer — read the targets again before retrying' });
    const data = await r.json().catch(() => ({}));
    if (r.ok) return res.status(200).json({ saved: data });
    const msg = String(data.message || '');
    if (msg.startsWith('stale')) return res.status(409).json({ error: 'Someone changed this target first. Read again and reconsider.', detail: msg });
    return res.status(400).json({ error: msg.replace(/^invalid: /, '') || 'Save refused' });
  }
  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Use GET or POST' });
}
function safe(s) { try { return JSON.parse(s); } catch { return {}; } }
