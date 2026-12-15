-- D6 fix: every target change records who made it (GitHub issue #2).
-- Adds the editor's name to the change log and to the current row, and makes the save function require it.
-- Rows saved before this fix are marked 'unknown (before D6 fix)'; nothing else changes.

alter table gumbel_quiz.bank_target_log add column if not exists changed_by text;
update gumbel_quiz.bank_target_log set changed_by = 'unknown (before D6 fix)' where changed_by is null;
alter table gumbel_quiz.bank_target_log alter column changed_by set not null;
alter table gumbel_quiz.bank_target_log drop constraint if exists bank_target_log_changed_by_check;
alter table gumbel_quiz.bank_target_log add constraint bank_target_log_changed_by_check check (length(btrim(changed_by)) between 2 and 60);

alter table gumbel_quiz.bank_target add column if not exists updated_by text;
update gumbel_quiz.bank_target set updated_by = 'unknown (before D6 fix)' where updated_by is null;
alter table gumbel_quiz.bank_target alter column updated_by set not null;

-- The old four-argument version could save without a name, so it is removed.
drop function if exists public.bank_target_save(smallint, numeric, integer, text);

create or replace function public.bank_target_save(p_level smallint, p_new numeric, p_expected_revision integer, p_reason text, p_changed_by text)
returns json language plpgsql security definer set search_path = '' as $$
declare r gumbel_quiz.bank_target%rowtype; who text := btrim(coalesce(p_changed_by, ''));
begin
  if p_new is null or p_new < 0 or p_new > 100 then raise exception 'invalid: target must be between 0 and 100'; end if;
  if p_reason is null or length(btrim(p_reason)) < 15 then raise exception 'invalid: reason needs at least 15 characters'; end if;
  if length(who) < 2 or length(who) > 60 then raise exception 'invalid: give your name (2 to 60 characters)'; end if;
  select * into r from gumbel_quiz.bank_target where level = p_level for update;
  if not found then raise exception 'invalid: unknown level'; end if;
  if r.revision <> p_expected_revision then raise exception 'stale: revision is now %', r.revision; end if;
  if r.target_pct = p_new then raise exception 'invalid: new value equals the current value'; end if;
  insert into gumbel_quiz.bank_target_log(level, old_pct, new_pct, old_revision, new_revision, reason, changed_by)
    values (p_level, r.target_pct, p_new, r.revision, r.revision + 1, btrim(p_reason), who);
  update gumbel_quiz.bank_target set target_pct = p_new, revision = revision + 1, updated_at = now(), reason = btrim(p_reason), updated_by = who
    where level = p_level returning * into r;
  return json_build_object('level', r.level, 'target_pct', r.target_pct, 'revision', r.revision, 'updated_at', r.updated_at,
    'reason', r.reason, 'updated_by', r.updated_by);
end $$;
revoke all on function public.bank_target_save(smallint, numeric, integer, text, text) from public, anon, authenticated;
grant execute on function public.bank_target_save(smallint, numeric, integer, text, text) to service_role;

create or replace function public.bank_target_read()
returns json language sql security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('level', level, 'metric', metric, 'target_pct', target_pct,
         'revision', revision, 'updated_at', updated_at, 'reason', reason, 'updated_by', updated_by) order by level), '[]'::json)
  from gumbel_quiz.bank_target;
$$;
