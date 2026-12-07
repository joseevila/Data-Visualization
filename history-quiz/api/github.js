// GET /api/github — read-only connection check: names the repository and whether Issues are enabled. Opens nothing.
// GITHUB_TOKEN (fine-grained, one repository, Issues: read and write) and GITHUB_REPO ("owner/name") live only in Vercel env vars.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'Use GET' }); }
  const token = (process.env.GITHUB_TOKEN || '').trim(), repo = (process.env.GITHUB_REPO || '').trim();
  const missing = [['GITHUB_TOKEN', token], ['GITHUB_REPO', repo]].filter(([, v]) => !v).map(([n]) => n);
  if (missing.length) return res.status(503).json({ error: 'GitHub is not configured', missing });
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return res.status(503).json({ error: 'GITHUB_REPO must look like owner/name' });
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'quiz-dashboard' };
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
