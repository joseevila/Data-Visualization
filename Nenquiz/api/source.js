// POST /api/source — the n8n Source Agent proposes a source for the lab record that has none; a person decides.
// find: returns a proposal, saves nothing. approve/reject: needs name + passcode and is logged first; an approved
// source is added to the record, which the guide agent then judges again and saves.
import { randomUUID } from 'node:crypto';
import { sameSite, callN8n } from './_n8n.js';
import { LAB_RECORDS } from './_records.js';
const RECORD = LAB_RECORDS.find((r) => !r.source);
const clean = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Use POST' }); }
  if (!sameSite(req)) return res.status(403).json({ error: 'Not allowed' });
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }

  if (b.action === 'find') {
    if (!process.env.EDIT_PASSCODE || b.passcode !== process.env.EDIT_PASSCODE) return res.status(401).json({ error: 'Wrong passcode — no search was run' });
    const selection = `Record: ${JSON.stringify(RECORD)}`;
    const { data, error } = await callN8n({ route: 'source', selection });
    if (error) return res.status(502).json({ error });
    let a = {};
    try { a = JSON.parse(String(data.output).match(/\{[\s\S]*\}/)[0]); } catch { /* handled below */ }
    // Accept only an address the search really returned, for an article whose text states the record's year.
    const page = pagesFrom(data.steps).find((p) => p.fullurl === a.url);
    if (!page || !String(page.extract).includes(String(RECORD.year))) return res.status(200).json({ record: RECORD, proposal: null, why: 'No search result both matched the agent’s choice and stated the year' });
    return res.status(200).json({ record: RECORD, proposal: { requestId: randomUUID(), title: page.title, url: page.fullurl } });
  }

  if (!['approve', 'reject'].includes(b.action)) return res.status(400).json({ error: 'Unknown action' });
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: key, EDIT_PASSCODE } = process.env;
  if (!SUPABASE_URL || !key || !EDIT_PASSCODE) return res.status(503).json({ error: 'Approvals are not configured' });
  if (b.passcode !== EDIT_PASSCODE) return res.status(401).json({ error: 'Wrong passcode' });
  const approver = clean(b.approver, 60), url = clean(b.url, 300), requestId = clean(b.requestId, 60);
  if (!approver || !requestId || !url.startsWith('https://en.wikipedia.org/')) return res.status(400).json({ error: 'Name and a Wikipedia source are required' });
  const rpc = (fn, args) => fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const approved = b.action === 'approve';
  const logged = await rpc('ai_approval_add', { p_request: requestId, p_approver: approver, p_decision: approved ? 'approved' : 'rejected', p_action: 'source',
    p_title: `Source for ${RECORD.id}`, p_draft: url, p_rule: 'R1 requires source', p_result: approved ? 'Approved: running' : 'Rejected: nothing was run' }).catch(() => null);
  if (!logged?.ok) return res.status(logged?.status === 409 ? 409 : 502).json({ error: logged?.status === 409 ? 'This proposal was already decided' : 'Could not save the decision. Nothing was run.' });
  if (!approved) return res.status(200).json({ rejected: true });
  const { data, error } = await callN8n({ route: 'guide', record: { ...RECORD, source: url }, requestId });
  const savedId = /^[0-9a-f-]{36}$/.test(data?.savedId || '') ? data.savedId : null;
  await rpc('ai_approval_result', { p_request: requestId, p_result: savedId ? `Saved result ${savedId}` : `Not saved: ${error || data?.error || 'no row ID'}` }).catch(() => null);
  return savedId ? res.status(200).json({ savedId }) : res.status(502).json({ error: `Approved, but nothing was saved: ${error || data?.error || 'no row ID'}` });
}

function pagesFrom(steps) {
  return (steps || []).flatMap((s) => {
    try { const j = JSON.parse(s.result); return (Array.isArray(j) ? j : [j]).flatMap((x) => Object.values(x?.query?.pages || {})); } catch { return []; }
  });
}
