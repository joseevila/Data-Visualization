// GET /api/trello — read-only connection check: names the destination board and list. Creates nothing.
// POST /api/trello — creates ONE reviewed card (passcode + confirmed). Refuses a second card with the same title.
// TRELLO_KEY, TRELLO_TOKEN and TRELLO_LIST_ID live only in Vercel env vars; they are never returned.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Use GET or POST' }); }
  const { TRELLO_TOKEN, TRELLO_LIST_ID } = process.env;
  const TRELLO_KEY = process.env.TRELLO_API_KEY || process.env.TRELLO_KEY;
  const missing = [['TRELLO_API_KEY', TRELLO_KEY], ['TRELLO_TOKEN', TRELLO_TOKEN], ['TRELLO_LIST_ID', TRELLO_LIST_ID]].filter(([, v]) => !v).map(([n]) => n);
  if (missing.length) return res.status(503).json({ error: 'Trello is not configured', missing });
  // Credentials go in the header, not the URL, so they do not end up in logs.
  const headers = { Authorization: `OAuth oauth_consumer_key="${TRELLO_KEY.trim()}", oauth_token="${TRELLO_TOKEN.trim()}"`, Accept: 'application/json' };
  if (req.method === 'POST') return create(req, res, headers, TRELLO_LIST_ID.trim());
  try {
    const r = await fetch(`https://api.trello.com/1/lists/${encodeURIComponent(TRELLO_LIST_ID.trim())}?fields=name,closed&board=true&board_fields=name,closed`, { headers });
    if (!r.ok) return res.status(502).json({ error: 'Trello refused the request', status: r.status });
    const list = await r.json();
    return res.status(200).json({ connected: true, board: list.board?.name, list: list.name, listArchived: list.closed, cardsCreated: 'none by this check' });
  } catch {
    return res.status(504).json({ error: 'No answer from Trello' });
  }
}

const HOSTS = ['nenquiz-history.vercel.app', 'localhost', '127.0.0.1'];
async function create(req, res, headers, listId) {
  let host = '';
  try { host = new URL(req.headers.origin || req.headers.referer || '').hostname; } catch { host = ''; }
  if (!HOSTS.includes(host) && !(host.endsWith('.vercel.app') && host.startsWith('nenquiz-history'))) return res.status(403).json({ error: 'Not allowed' });
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  if (!process.env.EDIT_PASSCODE || b.passcode !== process.env.EDIT_PASSCODE) return res.status(401).json({ error: 'Wrong passcode — no card was created' });
  if (b.confirmed !== true) return res.status(400).json({ error: 'Not confirmed — no card was created' });
  const name = typeof b.title === 'string' ? b.title.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  const desc = typeof b.description === 'string' ? b.description.trim().slice(0, 4000) : '';
  const marker = typeof b.requestId === 'string' ? b.requestId.replace(/[^a-z0-9-]/gi, '').slice(0, 40) : '';
  if (!name || !desc || !marker) return res.status(400).json({ error: 'Title and description are required' });
  try {
    const cur = await fetch(`https://api.trello.com/1/lists/${encodeURIComponent(listId)}/cards?fields=name,shortUrl`, { headers });
    if (!cur.ok) return res.status(502).json({ error: 'Could not check the list — no card was created', status: cur.status });
    const same = (await cur.json()).find((c) => c.name === name);
    if (same) return res.status(409).json({ error: 'A card with this title already exists', id: same.id, url: same.shortUrl });
    const r = await fetch('https://api.trello.com/1/cards', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ idList: listId, name, desc: `${desc}\n\nRequest marker: ${marker}`, pos: 'top' }),
    });
    if (!r.ok) return res.status(502).json({ error: 'Trello refused the card', status: r.status });
    const c = await r.json();
    return res.status(200).json({ id: c.id, url: c.shortUrl, requestId: marker });
  } catch {
    return res.status(504).json({ error: 'No answer from Trello — open the list and check before trying again' });
  }
}
