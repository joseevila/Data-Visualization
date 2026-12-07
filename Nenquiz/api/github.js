// GET /api/github — read-only connection check: names the repository and whether Issues are enabled. Opens nothing.
// POST /api/github — opens ONE reviewed issue (passcode + confirmed). Refuses a second issue with the same title.
// GITHUB_TOKEN (fine-grained, one repository, Issues: read and write) and GITHUB_REPO ("owner/name") live only in Vercel env vars.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'Use GET or POST' }); }
  const token = (process.env.GITHUB_TOKEN || process.env.Github_token || '').trim(), repo = (process.env.GITHUB_REPO || '').trim();
  const missing = [['GITHUB_TOKEN', token], ['GITHUB_REPO', repo]].filter(([, v]) => !v).map(([n]) => n);
  if (missing.length) return res.status(503).json({ error: 'GitHub is not configured', missing });
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return res.status(503).json({ error: 'GITHUB_REPO must look like owner/name' });
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'quiz-dashboard' };
  if (req.method === 'POST') return create(req, res, headers, repo);
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}`, { headers });
    if (!r.ok) return res.status(502).json({ error: 'GitHub refused the request', status: r.status });
    const d = await r.json();
    // Listing issues proves the token can read Issues; write access is only proven by the first real issue.
    const i = await fetch(`https://api.github.com/repos/${repo}/issues?state=all&per_page=1`, { headers });
    return res.status(200).json({ connected: true, repository: d.full_name, private: d.private, issuesEnabled: d.has_issues, issuesReadable: i.ok, issuesCreated: 'none by this check' });
  } catch {
    return res.status(504).json({ error: 'No answer from GitHub' });
  }
}

const HOSTS = ['nenquiz-history.vercel.app', 'localhost', '127.0.0.1'];
async function create(req, res, headers, repo) {
  let host = '';
  try { host = new URL(req.headers.origin || req.headers.referer || '').hostname; } catch { host = ''; }
  if (!HOSTS.includes(host) && !(host.endsWith('.vercel.app') && host.startsWith('nenquiz-history'))) return res.status(403).json({ error: 'Not allowed' });
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  if (!process.env.EDIT_PASSCODE || b.passcode !== process.env.EDIT_PASSCODE) return res.status(401).json({ error: 'Wrong passcode — no issue was created' });
  if (b.confirmed !== true) return res.status(400).json({ error: 'Not confirmed — no issue was created' });
  const title = typeof b.title === 'string' ? b.title.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  const body = typeof b.body === 'string' ? b.body.trim().slice(0, 6000) : '';
  const marker = typeof b.requestId === 'string' ? b.requestId.replace(/[^a-z0-9-]/gi, '').slice(0, 40) : '';
  if (!title || !body || !marker) return res.status(400).json({ error: 'Title and description are required' });
  try {
    const cur = await fetch(`https://api.github.com/repos/${repo}/issues?state=all&per_page=100`, { headers });
    if (!cur.ok) return res.status(502).json({ error: 'Could not check existing issues — nothing was created', status: cur.status });
    const same = (await cur.json()).find((i) => i.title === title);
    if (same) return res.status(409).json({ error: 'An issue with this title already exists', number: same.number, url: same.html_url });
    const r = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, body: `${body}\n\nRequest marker: ${marker}` }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error: 'GitHub refused the issue', status: r.status });
    return res.status(200).json({ number: d.number, url: d.html_url, requestId: marker });
  } catch {
    return res.status(504).json({ error: 'No answer from GitHub — check the Issues page before trying again' });
  }
}
