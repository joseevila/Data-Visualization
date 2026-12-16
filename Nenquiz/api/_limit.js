// Shared: per-connection rate limit for the public AI routes (S5, GitHub #4). Players use these without a key,
// so instead of a key each connection gets a small budget per minute, counted in Supabase (public.api_rate_hit).
// Only a keyed hash of the IP is sent; if Supabase does not answer, the request is allowed so the quiz keeps working.
import { createHmac } from 'node:crypto';

export async function overLimit(req, bucket, max) {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!url || !key) return false;
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const who = createHmac('sha256', key).update(`${bucket}:${ip}`).digest('hex').slice(0, 40);
  try {
    const r = await fetch(`${url}/rest/v1/rpc/api_rate_hit`, {
      method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_who: who, p_max: max, p_window_s: 60 }), signal: AbortSignal.timeout(2000),
    });
    return r.ok ? (await r.json()) === false : false;
  } catch { return false; }
}

export const TOO_MANY = { error: 'Too many requests from your connection. Wait a minute and try again.' };
