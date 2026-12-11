-- Rate limiter under exact concurrency (found by the Phase 7 load run, 2026-12-10).
-- _check_rate counted the user's recent actions and then inserted a new one, without a lock: requests that arrived at the same
-- instant all saw the same count and all passed (45 simultaneous game moves: 42 accepted, limit 40). A transaction-scoped advisory
-- lock per (user, action) now serialises the count-then-insert for the same user and the same action. Other users and other actions
-- do not wait for each other. The lock is taken before any other lock a caller takes (every caller checks the rate first), and a
-- transaction that checks several actions takes them in the same order, so it cannot deadlock.
-- Same signature, same grants (CREATE OR REPLACE keeps them). Idempotent.
create or replace function public._check_rate(act text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  l  public.chat_limits;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into l from public.chat_limits where action = act;
  if not found or l.window_seconds = 0 then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('rate:' || me::text || ':' || act, 0));
  if (select count(*) from public.rate_events e
       where e.user_id = me and e.action = act and e.created_at > now() - make_interval(secs => l.window_seconds)) >= l.max_count then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.rate_events (user_id, action) values (me, act);
  delete from public.rate_events e where e.user_id = me and e.created_at < now() - interval '2 days';
end;
$$;
