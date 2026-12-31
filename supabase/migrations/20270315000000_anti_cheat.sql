-- Cheating at the arena games (docs/ANTI-CHEAT.md): what the arena server noticed about a player and matches that look given away reach the staff panel
-- (Güvenlik); nobody is punished by it. A match nobody played, and a match somebody was hardly in, pays no reward.
-- Rollback: supabase/rollback/20270315000000_anti_cheat.down.sql. Verified by supabase/verification/local_anti_cheat.py.

alter table public.security_events drop constraint if exists security_events_kind_check;
alter table public.security_events add constraint security_events_kind_check check (kind in ('unauthorized_access', 'role_change', 'report_abuse', 'mass_reporting', 'spam_suspected', 'suspicious_reward', 'suspicious_wallet',
  'suspicious_session', 'restricted_attempt', 'account_takeover_suspected', 'abnormal_api_usage', 'game_cheating'));

create or replace function public._game_award() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int; e jsonb; seat int;
begin
  begin
    if coalesce((new.metadata->>'left')::boolean, false) then return null; end if;
    select count(*) into n from public.game_results r where r.session_id = new.session_id and not coalesce((r.metadata->>'left')::boolean, false);
    if new.rank > n then return null; end if;
    -- A match of the arena server that nobody played pays nobody, and who was away for most of one is paid nothing (docs/ANTI-CHEAT.md).
    select x.state->'engine', array_position(x.players, new.user_id) - 1 into e, seat from public.game_sessions x where x.id = new.session_id;
    if jsonb_typeof(e) = 'object' and e ?& array['begun', 'tries', 'result'] and (e->>'how' = 'lost' or coalesce(e->'result'->'idle' @> to_jsonb(seat), false)) then return null; end if;
    perform public._reward_book_session(new.user_id, new.game_id, new.session_id, 'game', 'finished', new.rank, n, new.outcome = 'win', 0,
                                        new.duration_seconds, new.score,
      jsonb_build_object('friend_play', exists (select 1 from public.game_results o where o.session_id = new.session_id and o.user_id <> new.user_id
                                                 and public.are_friends(new.user_id, o.user_id))));
  exception when others then
    raise warning 'game award failed for session %: %', new.session_id, sqlerrm;
  end;
  return null;
end;
$$;

-- Called by the games server through `okey-bank` when a match of the arena is over. One row a match, player and kind.
create or replace function public.arena_signals(p_room uuid, p_session uuid, p_signals jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare s public.game_sessions; x jsonb; n int := 0; what text; who uuid;
begin
  select * into s from public.game_sessions where id = p_session and room_id = p_room;
  if not found or jsonb_typeof(p_signals) is distinct from 'array' then return 0; end if;
  for x in select e from jsonb_array_elements(p_signals) with ordinality t(e, i) where i <= 40 loop
    what := x->>'kind';
    if what is null or what not in ('refused', 'flooding', 'dropping', 'stalling', 'absent') or jsonb_typeof(x->'n') is distinct from 'number' then continue; end if;
    select p into who from unnest(s.players) p where p::text = x->>'user';
    if who is null then continue; end if;
    perform public._security_event('game_cheating', case when what in ('refused', 'flooding') then 'medium' else 'low' end, who, 'game_session', s.id::text,
      jsonb_build_object('sign', what, 'count', least(greatest((x->>'n')::numeric, 0), 1000000), 'game_id', s.game_id), 'arena:' || s.id::text || ':' || who::text || ':' || what);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Two people, the same winner again and again, and the other one always gone before the end.
create or replace function public._security_scan_games(daykey text) returns void
language sql security definer set search_path = '' as $$
  insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
  select 'game_cheating', 'medium', w.user_id, 'user', w.user_id::text, jsonb_build_object('sign', 'given_away', 'count', count(*), 'by', l.user_id, 'game_id', w.game_id),
         'given:' || w.user_id::text || ':' || l.user_id::text || ':' || w.game_id || ':' || daykey
    from public.game_results w
    join public.game_results l on l.session_id = w.session_id and l.user_id <> w.user_id and coalesce((l.metadata->>'left')::boolean, false)
    join public.game_sessions s on s.id = w.session_id and cardinality(s.players) = 2
   where w.outcome = 'win' and s.completed_at > now() - interval '1 day'
   group by w.user_id, l.user_id, w.game_id having count(*) >= coalesce(public._limit('sec_given_wins'), 6)
  on conflict (dedupe_key) do nothing;
$$;

create or replace function public._security_scan(force boolean default false) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  before_count bigint := (select count(*) from public.security_events);
  last timestamptz;
  hourkey text := to_char(date_trunc('hour', now()), 'YYYYMMDDHH24');
  daykey text := to_char(now(), 'YYYYMMDD');
  lim integer;
begin
  select s.last_run into last from public.security_scan_state s where s.id = 1 for update;
  if not force and last is not null and last > now() - interval '5 minutes' then return 0; end if;
  update public.security_scan_state set last_run = now() where id = 1;

  -- many reports from one user
  lim := coalesce(public._limit('sec_reports_by_user'), 10);
  insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
  select 'report_abuse', 'medium', r.reporter_id, 'user', r.reporter_id::text, jsonb_build_object('reports_last_hour', count(*)),
         'report_abuse:' || r.reporter_id::text || ':' || hourkey
    from public.user_reports r where r.created_at > now() - interval '1 hour' and r.reporter_id is not null
   group by r.reporter_id having count(*) >= lim
  on conflict (dedupe_key) do nothing;

  -- many different people reporting one person
  lim := coalesce(public._limit('sec_reports_against'), 5);
  insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
  select 'mass_reporting', 'high', r.target_user_id, 'user', r.target_user_id::text, jsonb_build_object('distinct_reporters_24h', count(distinct r.reporter_id)),
         'mass_reporting:' || r.target_user_id::text || ':' || daykey
    from public.user_reports r where r.created_at > now() - interval '1 day' and r.target_user_id is not null
   group by r.target_user_id having count(distinct r.reporter_id) >= lim
  on conflict (dedupe_key) do nothing;

  -- the economy engine's own flags (Phase 8)
  if to_regclass('public.economy_flags') is not null then
    insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
    select 'suspicious_reward', case when f.kind = 'big_reward' then 'medium' else 'low' end, f.user_id, 'economy_flag', f.id::text,
           jsonb_build_object('flag', f.kind, 'game_id', f.game_id, 'day', f.day), 'economy_flag:' || f.id::text
      from public.economy_flags f where f.created_at > now() - interval '2 days'
    on conflict (dedupe_key) do nothing;
  end if;

  -- gift bursts (Phase 8 gifts)
  if to_regclass('public.user_gifts') is not null then
    lim := coalesce(public._limit('sec_gift_burst'), 20);
    insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
    select 'suspicious_wallet', 'medium', g.sender_id, 'user', g.sender_id::text,
           jsonb_build_object('gifts_10_min', count(*), 'coins', sum(g.price), 'recipients', count(distinct g.recipient_id)),
           'gift_burst:' || g.sender_id::text || ':' || hourkey
      from public.user_gifts g where g.created_at > now() - interval '10 minutes'
     group by g.sender_id having count(*) >= lim
    on conflict (dedupe_key) do nothing;
  end if;

  -- message floods (counts only, never content)
  lim := coalesce(public._limit('sec_message_burst'), 300);
  insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
  select 'spam_suspected', 'medium', m.sender_id, 'user', m.sender_id::text, jsonb_build_object('messages_10_min', count(*), 'conversations', count(distinct m.conversation_id)),
         'spam:' || m.sender_id::text || ':' || hourkey
    from public.messages m where m.created_at > now() - interval '10 minutes' and m.sender_id is not null and m.type <> 'system'
   group by m.sender_id having count(*) >= lim
  on conflict (dedupe_key) do nothing;

  -- many active sessions (Supabase Auth table; skipped where it does not exist or cannot be read)
  begin
    if to_regclass('auth.sessions') is not null then
      lim := coalesce(public._limit('sec_sessions'), 10);
      execute format($q$
        insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
        select 'suspicious_session', 'medium', s.user_id, 'user', s.user_id::text, jsonb_build_object('active_sessions', count(*)),
               'sessions:' || s.user_id::text || ':' || %L
          from auth.sessions s where s.not_after is null or s.not_after > now()
         group by s.user_id having count(*) >= %s
        on conflict (dedupe_key) do nothing$q$, daykey, lim);
    end if;
  exception when others then null;   -- no privilege on auth.sessions: the other detectors still count
  end;

  -- matches that look given away (docs/ANTI-CHEAT.md)
  perform public._security_scan_games(daykey);

  return (select count(*) from public.security_events) - before_count;
end;
$$;

revoke all on function public.arena_signals(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.arena_signals(uuid, uuid, jsonb) to service_role;
revoke all on function public._security_scan_games(text) from public, anon, authenticated;
