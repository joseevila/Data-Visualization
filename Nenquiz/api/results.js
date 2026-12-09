// GET /api/results?id=… — one saved routing result; without id, the 10 most recent. Reads Supabase server-side.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Use GET' }); }
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!SUPABASE_URL || !key) return res.status(503).json({ error: 'The database is not configured' });
  const id = new URL(req.url, 'http://x').searchParams.get('id');
  if (id && !/^[0-9a-f-]{36}$/.test(id)) return res.status(400).json({ error: 'That is not a result ID' });
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${id ? 'route_result_get' : 'route_result_recent'}`, {
    method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(id ? { p_id: id } : {}),
  }).catch(() => null);
  if (!r || !r.ok) return res.status(502).json({ error: 'Could not read the database' });
  const data = await r.json();
  if (id && !data) return res.status(404).json({ error: 'No saved result with that ID' });
  return res.status(200).json(id ? { result: data } : { results: data });
}
