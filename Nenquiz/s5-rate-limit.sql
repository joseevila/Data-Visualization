-- S5 (GitHub #4): per-connection rate limit for the public AI routes (tutor, figure explanations, study plan, suggestion).
-- Counted in Supabase so the limit holds across serverless instances. Only a keyed hash of the IP is stored, never the IP.
create table if not exists gumbel_quiz.api_rate_hit (
  who text not null,
  at  timestamptz not null default now()
);
create index if not exists api_rate_hit_who_at on gumbel_quiz.api_rate_hit (who, at);
alter table gumbel_quiz.api_rate_hit enable row level security;

-- true = allowed (and counted), false = over the limit for this window.
create or replace function public.api_rate_hit(p_who text, p_max integer, p_window_s integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare n integer;
begin
  if p_who is null or length(p_who) < 16 or p_max < 1 or p_window_s < 1 or p_window_s > 3600 then
    raise exception 'invalid: rate limit arguments';
  end if;
  delete from gumbel_quiz.api_rate_hit where at < now() - interval '1 hour';
  select count(*) into n from gumbel_quiz.api_rate_hit
   where who = p_who and at > now() - make_interval(secs => p_window_s);
  if n >= p_max then return false; end if;
  insert into gumbel_quiz.api_rate_hit (who) values (p_who);
  return true;
end $$;

revoke all on function public.api_rate_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.api_rate_hit(text, integer, integer) to service_role;
