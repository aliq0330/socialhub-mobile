-- What a match is worth, and everybody's statistics (docs/GAME-STATS.md; the owner's decisions of 2026-12-31).
--
--  * Playing against the computer never gives anything: no XP, coins, missions, achievements, statistics, rankings or bond points. At least one real
--    person must have stood on the other side (`_match_real`).
--  * Coins: a quick match pays in full. A room of friends, an invitation or a game in a chat pays coins for the first five matches of a day, XP always.
--    With exactly the same people: ten matches in full, ten at half, then none. The day's ceiling is 1500 coins (it was 3000).
--  * `player_matches`: one row per person and finished match, for every game alike. The statistics, the list of matches and the rankings read only it.
--    Rankings count quick matches; what was played before this day keeps its place, and nothing that was earned is taken back.
--  * Who may see somebody's statistics: `user_privacy_settings.show_game_stats` (friends unless changed), never more open than the profile itself.
-- Additive: no function changes its signature. Safe to run twice. Rollback: supabase/rollback/20270322000000_game_stats.down.sql

insert into public.economy_settings (key, int_value, note) values
  ('same_group_paid_games', 20, 'matches a day with exactly the same people that pay coins at all (from same_group_full_games on: half)'),
  ('room_coin_games', 5, 'matches a day outside quick match (rooms, invitations, chats) that pay coins'),
  ('same_group_counted_games', 10, 'matches a day with exactly the same people that count in the statistics and rankings')
on conflict (key) do nothing;
update public.economy_settings set int_value = 1500 where key = 'global_daily_coin_cap' and int_value = 3000;

alter table public.user_privacy_settings add column if not exists show_game_stats text not null default 'friends';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'user_privacy_settings_show_game_stats_check') then
    alter table public.user_privacy_settings add constraint user_privacy_settings_show_game_stats_check check (show_game_stats in ('public', 'friends', 'private'));
  end if;
end $$;
grant insert (show_game_stats), update (show_game_stats) on public.user_privacy_settings to authenticated;

-- What came from matches outside quick match: the rankings leave it out.
alter table public.reward_profiles add column if not exists room_xp integer not null default 0;
alter table public.wallets add column if not exists room_coins bigint not null default 0;
alter table public.game_player_progress add column if not exists room_xp integer not null default 0;
alter table public.game_player_progress add column if not exists room_wins integer not null default 0;
alter table public.weekly_progress add column if not exists room_xp integer not null default 0;
alter table public.weekly_progress add column if not exists room_wins integer not null default 0;
alter table public.weekly_progress add column if not exists room_coins integer not null default 0;
alter table public.season_progress add column if not exists room_xp integer not null default 0;
alter table public.season_progress add column if not exists room_wins integer not null default 0;
alter table public.season_progress add column if not exists room_coins integer not null default 0;

create table if not exists public.player_matches (
  match_id   uuid not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  game_id    text not null references public.games (id) on delete cascade,
  room_id    uuid references public.game_rooms (id) on delete set null,
  played_at  timestamptz not null default now(),
  outcome    text not null check (outcome in ('win', 'loss', 'draw')),
  rank       integer not null,
  score      integer not null default 0,
  players    integer not null,
  seconds    integer not null default 0,
  quick      boolean not null,
  real       boolean not null,
  left_early boolean not null default false,
  counted    boolean not null,
  ranked     boolean not null,
  before     boolean not null default false,
  grp        text,
  stats      jsonb not null default '{}'::jsonb,
  primary key (match_id, user_id)
);
comment on table public.player_matches is 'One row per person and finished match. real = a real person stood on the other side; quick = found by quick match; counted = in the statistics; ranked = in the rankings; before = played before these rules. Written by triggers only, no client access.';
create index if not exists player_matches_user_idx on public.player_matches (user_id, played_at desc);
create index if not exists player_matches_user_game_idx on public.player_matches (user_id, game_id, played_at desc);
create index if not exists player_matches_ranked_idx on public.player_matches (game_id, played_at desc) where ranked;
create index if not exists player_matches_room_idx on public.player_matches (room_id);
alter table public.player_matches enable row level security;
revoke all on public.player_matches from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- What kind of match it was
-- ---------------------------------------------------------------------------

/* The side a person was on; null = everybody played for themselves. */
create or replace function public._match_side(s public.game_sessions, uid uuid) returns text
language plpgsql immutable set search_path = '' as $$
declare
  seat int := array_position(s.players, uid) - 1;
  e    jsonb := s.state->'engine';
  r    jsonb := s.state->'engine'->'result';
  cfg  jsonb := coalesce(s.state->'settings', '{}'::jsonb);
begin
  if seat is null then return null; end if;
  if s.game_id = 'starship' then return r->'stats'->'traitor'->>seat; end if;
  if s.game_id = 'okey' and jsonb_typeof(e->'seats') = 'array' then
    if coalesce((e->'game'->'config'->>'team')::boolean, false) then
      return (select ((x.n - 1) % 2)::text from jsonb_array_elements_text(e->'seats') with ordinality x(id, n) where x.id = uid::text);
    end if;
    return null;
  end if;
  if jsonb_typeof(r->'sides') = 'array' then return r->'sides'->>seat; end if;
  if jsonb_typeof(r->'stats'->'team') = 'array' then return r->'stats'->'team'->>seat; end if;
  if cfg->>'sides' = 'together' then return 'people'; end if;
  if cfg->>'plan' ~ '^[01]{2,8}$' then return substr(cfg->>'plan', seat + 1, 1); end if;
  return null;
end;
$$;

/* Did a real person stand on the other side? A match nobody played is nobody's. */
create or replace function public._match_real(s public.game_sessions, uid uuid) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(s.state->'engine'->>'how', '') <> 'lost' and exists (
    select 1 from unnest(s.players) o where o <> uid
       and (public._match_side(s, uid) is null or public._match_side(s, o) is distinct from public._match_side(s, uid)));
$$;

/* Was it found by quick match? Not a group's own race (it only starts like one), and not somebody who came into the hall by an invitation. */
create or replace function public._match_quick(s public.game_sessions, uid uuid, strict boolean default true) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.game_rooms r where r.id = s.room_id and r.source = 'matchmaking' and (r.sides is not null or (r.visibility = 'public'
    and (not strict or (exists (select 1 from public.game_matchmaking_queue q where q.room_id = r.id and q.user_id = uid)
      and exists (select 1 from public.game_matchmaking_queue q where q.room_id = r.id and q.user_id = any (s.players) and q.user_id <> uid
                     and (public._match_side(s, uid) is null or public._match_side(s, q.user_id) is distinct from public._match_side(s, uid))))))));
$$;

/* The numbers of one person in a match, as far as the game counts them. What was done to a computer is left out. */
create or replace function public._match_stats(s public.game_sessions, uid uuid) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  seat int := array_position(s.players, uid) - 1;
  u    text := uid::text;
  e    jsonb := s.state->'engine';
  r    jsonb := s.state->'engine'->'result';
  out_ jsonb := '{}'::jsonb;
  bots boolean;
begin
  if seat is null then return out_; end if;
  if jsonb_typeof(r->'stats') = 'object' and jsonb_typeof(r->'score') = 'array' then
    bots := jsonb_array_length(r->'score') > cardinality(s.players);
    select coalesce(jsonb_object_agg(x.key, x.value->seat), '{}'::jsonb) into out_ from jsonb_each(r->'stats') x
     where jsonb_typeof(x.value) = 'array' and jsonb_typeof(x.value->seat) = 'number' and x.key !~ '^man' and x.key not in ('team', 'total', 'first', 'loot', 'blind')
       and not (bots and x.key in ('hits', 'outs', 'catches', 'pops', 'found', 'caught', 'jails', 'tackles', 'held', 'froze', 'fell'));
    if bots then
      select out_ || coalesce(jsonb_object_agg(substr(x.key, 4), x.value->seat), '{}'::jsonb) into out_ from jsonb_each(r->'stats') x
       where jsonb_typeof(x.value) = 'array' and jsonb_typeof(x.value->seat) = 'number' and x.key ~ '^man';
    end if;
    if s.game_id in ('hockey', 'headball') then out_ := out_ || jsonb_build_object('goals', r->'score'->seat, 'against', r->'score'->(1 - seat)); end if;
  elsif s.game_id = 'bowling' then out_ := jsonb_build_object('strikes', e->'strikes'->u, 'spares', e->'spares'->u);
  elsif s.game_id = 'hoops' then out_ := jsonb_build_object('made', e->'made'->u, 'thrown', e->'thrown'->u, 'row', e->'best'->u);
  elsif s.game_id = 'trivia' then out_ := jsonb_build_object('correct', e->'correct'->u, 'asked', case when jsonb_typeof(e->'asked') = 'array' then jsonb_array_length(e->'asked') end);
  end if;
  return coalesce((select jsonb_object_agg(x.key, x.value) from jsonb_each(out_) x where jsonb_typeof(x.value) = 'number'), '{}'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Writing the rows
-- ---------------------------------------------------------------------------
create or replace function public._match_note(res public.game_results, earlier boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s     public.game_sessions;
  real_ boolean;
  quick_ boolean;
  gone  boolean := coalesce((res.metadata->>'left')::boolean, false);
  key_  text;
  n     int;
  least_ int;
  ok    boolean;
begin
  select * into s from public.game_sessions x where x.id = res.session_id;
  if not found then return; end if;
  real_ := public._match_real(s, res.user_id);
  quick_ := public._match_quick(s, res.user_id, not earlier);
  key_ := public._players_key(s.players);
  select count(*) into n from public.player_matches m where m.user_id = res.user_id and m.grp = key_ and m.real
     and m.played_at >= (((res.created_at at time zone 'Europe/Istanbul')::date)::timestamp at time zone 'Europe/Istanbul') and m.played_at <= res.created_at;
  select coalesce(max(c.min_play_seconds), 0) into least_ from public.game_reward_configs c where c.game_id = res.game_id and c.is_active;
  -- given up at once does not count, except for the one who went: nobody saves their numbers by leaving
  ok := real_ and (gone or res.duration_seconds >= least_ or coalesce((res.metadata->>'chat')::boolean, false)) and n < coalesce(public._setting('same_group_counted_games'), 1000000);
  insert into public.player_matches (match_id, user_id, game_id, room_id, played_at, outcome, rank, score, players, seconds, quick, real, left_early, counted, ranked, before, grp, stats)
  values (res.session_id, res.user_id, res.game_id, res.room_id, res.created_at, res.outcome, res.rank, res.score, cardinality(s.players), res.duration_seconds,
          quick_, real_, gone, ok, case when earlier then real_ else ok and quick_ end, earlier, key_, case when real_ then public._match_stats(s, res.user_id) else '{}'::jsonb end)
  on conflict (match_id, user_id) do nothing;
end;
$$;

create or replace function public._match_noted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public._match_note(new, false);
  return null;
exception when others then
  raise warning 'match % not noted: %', new.session_id, sqlerrm; -- a finished match is never lost over its statistics
  return null;
end;
$$;
-- Triggers of a table run in the order of their names: this one before the rewards and the boards of the venues.
drop trigger if exists game_results_a_match on public.game_results;
create trigger game_results_a_match after insert on public.game_results for each row execute function public._match_noted();

/* The tables of the first Okey server (apps from before 2026-12-25) keep their own books; here they stand beside all the others. */
create or replace function public._okey_match_note(p public.okey_game_players, earlier boolean) returns void
language sql security definer set search_path = '' as $$
  insert into public.player_matches (match_id, user_id, game_id, played_at, outcome, rank, score, players, seconds, quick, real, counted, ranked, before, grp)
  select g.id, p.user_id, 'okey', g.ended_at, case when p.won then 'win' else 'loss' end, case when p.won then 1 else 2 end, p.score, 4,
         greatest(0, extract(epoch from g.ended_at - g.started_at)::int), false, true, true, earlier, earlier, 'okey:' || g.id::text
    from public.okey_games g
   where g.id = p.game_id and not exists (select 1 from public.game_sessions s where s.id = g.id) -- Okey rooms of today come from the results
     and g.complete and not g.with_bots and p.user_id is not null and exists (select 1 from auth.users u where u.id = p.user_id)
  on conflict (match_id, user_id) do nothing;
$$;
create or replace function public._okey_match_noted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public._okey_match_note(new, false);
  return null;
exception when others then raise warning 'okey match % not noted: %', new.game_id, sqlerrm; return null;
end;
$$;
drop trigger if exists okey_game_players_match on public.okey_game_players;
create trigger okey_game_players_match after insert on public.okey_game_players for each row execute function public._okey_match_noted();

-- Everything played so far, oldest first.
do $$
declare r public.game_results; p public.okey_game_players;
begin
  for r in select x.* from public.game_results x where not exists (select 1 from public.player_matches m where m.match_id = x.session_id and m.user_id = x.user_id) order by x.created_at, x.session_id loop
    perform public._match_note(r, true);
  end loop;
  for p in select x.* from public.okey_game_players x where x.user_id is not null loop perform public._okey_match_note(p, true); end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Reading: who may, the overview, one game, the list
-- ---------------------------------------------------------------------------
create or replace function public.can_view_game_stats(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(target = (select auth.uid()) or (public.can_view_profile(target) and exists (select 1 from public.user_privacy_settings s where s.user_id = target
    and (s.show_game_stats = 'public' or (s.show_game_stats = 'friends' and public.are_friends(target, (select auth.uid())))))), false);
$$;

/* The sums of one person's counted matches: of one kind, and of one game or all. */
create or replace function public._stats_sum(uid uuid, is_quick boolean, gid text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with m as materialized (
    select x.outcome, x.played_at, x.match_id, x.seconds, x.score, x.rank, row_number() over (order by x.played_at, x.match_id) as n
      from public.player_matches x where x.user_id = uid and x.counted and x.quick = is_quick and (gid is null or x.game_id = gid)
  ), runs as (
    select count(*) as len, max(w.n) as last from (select m.n, m.n - row_number() over (order by m.n) as island from m where m.outcome = 'win') w group by w.island
  )
  select jsonb_build_object('games', count(*), 'wins', count(*) filter (where m.outcome = 'win'), 'draws', count(*) filter (where m.outcome = 'draw'),
    'losses', count(*) filter (where m.outcome = 'loss'), 'seconds', coalesce(sum(m.seconds), 0), 'best_score', max(m.score), 'podiums', count(*) filter (where m.rank <= 3),
    'best_streak', coalesce((select max(r.len) from runs r), 0), 'streak', coalesce((select r.len from runs r where r.last = (select max(y.n) from m y)), 0),
    'form', coalesce((select jsonb_agg(f.outcome order by f.n desc) from (select y.outcome, y.n from m y order by y.n desc limit 10) f), '[]'::jsonb))
  from m;
$$;

create or replace function public._stats_who(target uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._game_me(); who uuid := coalesce(target, me);
begin
  if who <> me and (public.is_blocked_between(me, who) or not exists (select 1 from public.profiles p where p.id = who)) then raise exception 'not_found' using errcode = 'P0001'; end if;
  return who;
end;
$$;

create or replace function public.game_stats(target uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who uuid := public._stats_who(target); res jsonb := '{}'::jsonb; q boolean;
begin
  perform public._check_rate('economy_read');
  if not public.can_view_game_stats(who) then return jsonb_build_object('hidden', true, 'user', public._game_profile(who)); end if;
  foreach q in array array[true, false] loop
    res := res || jsonb_build_object(case when q then 'quick' else 'room' end, public._stats_sum(who, q, null) || jsonb_build_object('by_game',
      (select coalesce(jsonb_agg(jsonb_build_object('game_id', g.game_id, 'games', g.n, 'wins', g.w, 'draws', g.d, 'seconds', g.secs, 'last_at', g.last_at) order by g.n desc, g.last_at desc), '[]'::jsonb)
         from (select x.game_id, count(*) as n, count(*) filter (where x.outcome = 'win') as w, count(*) filter (where x.outcome = 'draw') as d, sum(x.seconds) as secs, max(x.played_at) as last_at
                 from public.player_matches x where x.user_id = who and x.counted and x.quick = q group by x.game_id) g)));
  end loop;
  return res || jsonb_build_object('hidden', false, 'user', public._game_profile(who),
    'achievements', (select count(*) from public.user_achievements a where a.user_id = who and a.unlocked_at is not null));
end;
$$;

create or replace function public.game_stats_of(gid text, target uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who uuid := public._stats_who(target); res jsonb := '{}'::jsonb; q boolean;
begin
  perform public._check_rate('economy_read');
  if not exists (select 1 from public.games g where g.id = gid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not public.can_view_game_stats(who) then return jsonb_build_object('hidden', true, 'user', public._game_profile(who)); end if;
  foreach q in array array[true, false] loop
    res := res || jsonb_build_object(case when q then 'quick' else 'room' end, public._stats_sum(who, q, gid) || jsonb_build_object('numbers',
      (select coalesce(jsonb_object_agg(k.key, jsonb_build_object('n', k.n, 'sum', k.total, 'max', k.most, 'min', k.least)), '{}'::jsonb)
         from (select x.key, count(*) as n, sum(x.value::numeric) as total, max(x.value::numeric) as most, min(x.value::numeric) as least
                 from public.player_matches m cross join lateral jsonb_each_text(m.stats) x
                where m.user_id = who and m.game_id = gid and m.counted and m.quick = q group by x.key) k)));
  end loop;
  return res || jsonb_build_object('hidden', false, 'user', public._game_profile(who), 'level', coalesce((select g.level from public.game_player_progress g where g.user_id = who and g.game_id = gid), 1),
    'achievements', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'icon', a.icon, 'rarity', a.rarity, 'unlocked_at', u.unlocked_at) order by u.unlocked_at desc), '[]'::jsonb)
                       from public.user_achievements u join public.achievements a on a.id = u.achievement_id where u.user_id = who and a.game_id = gid and u.unlocked_at is not null),
    'achievements_total', (select count(*) from public.achievements a where a.game_id = gid and a.is_active));
end;
$$;

/* The matches of a person, newest first, every game in one list. Whom somebody else played with is not told to strangers. */
create or replace function public.game_matches(target uuid default null, gid text default null, is_quick boolean default null, lim integer default 30, before_time timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); who uuid := public._stats_who(target);
begin
  perform public._check_rate('economy_read');
  if not public.can_view_game_stats(who) then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'session_id', x.match_id, 'game_id', x.game_id, 'room_id', x.room_id, 'room_name', case when who = me then r.name end, 'score', x.score, 'rank', x.rank, 'outcome', x.outcome,
      'duration_seconds', x.seconds, 'played_at', x.played_at, 'quick', x.quick, 'counted', x.counted, 'left', x.left_early, 'players', x.players,
      'open', who = me and x.room_id is not null,
      'opponents', case when who = me then (select coalesce(jsonb_agg(jsonb_build_object('user', public._game_profile(o.user_id), 'score', o.score, 'rank', o.rank) order by o.rank, o.user_id), '[]'::jsonb)
                    from public.player_matches o where o.match_id = x.match_id and o.user_id <> me) else '[]'::jsonb end
    ) order by x.played_at desc, x.match_id), '[]'::jsonb)
    from (select * from public.player_matches y where y.user_id = who and y.real and (gid is null or y.game_id = gid) and (is_quick is null or y.quick = is_quick)
             and (before_time is null or y.played_at < before_time) order by y.played_at desc, y.match_id limit greatest(1, least(coalesce(lim, 30), 100))) x
    left join public.game_rooms r on r.id = x.room_id);
end;
$$;

revoke execute on function public._match_side(public.game_sessions, uuid), public._match_real(public.game_sessions, uuid), public._match_quick(public.game_sessions, uuid, boolean),
  public._match_stats(public.game_sessions, uuid), public._match_note(public.game_results, boolean), public._match_noted(), public._okey_match_note(public.okey_game_players, boolean),
  public._okey_match_noted(), public._stats_sum(uuid, boolean, text), public._stats_who(uuid) from public, anon, authenticated;
revoke execute on function public.can_view_game_stats(uuid), public.game_stats(uuid), public.game_stats_of(text, uuid), public.game_matches(uuid, text, boolean, integer, timestamptz) from public, anon;
grant execute on function public.can_view_game_stats(uuid), public.game_stats(uuid), public.game_stats_of(text, uuid), public.game_matches(uuid, text, boolean, integer, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Rewards: as before, plus who the rival was and how the match came about
-- ---------------------------------------------------------------------------
create or replace function public._reward_book_session(uid uuid, gid text, sid uuid, src text, st text, place integer, players integer, won boolean, units integer, duration integer, score integer, ctx jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  cfg      public.game_reward_configs;
  today    date := public._economy_day();
  booked   int;
  fin_today int;
  xp_today int;
  coin_today int;
  capped   boolean;
  trunc    boolean := false;
  first    boolean;
  calc     jsonb;
  m        record;
  mx       int := 100;
  mc       int := 100;
  mmax     int := coalesce(public._setting('max_multiplier_x100'), 500);
  gx       int;
  gc       int;
  glx      int;
  g_xp_day int;
  g_coin_day int;
  gp       public.game_player_progress;
  xr       jsonb;
  glr      jsonb;
  streak   int;
  p        public.reward_profiles;
  used_item text;
  after    jsonb;
  detail   jsonb;
  j        jsonb;
  outside  boolean := coalesce((ctx->>'outside')::boolean, false);  -- a match that is not in game_sessions (Okey, docs/OKEY.md)
  grp      text;                                                    -- who played, as one word: the same people always give the same one
  short    boolean;
  halved   boolean := false;
  ses      public.game_sessions;
  quick    boolean := false;                                        -- found by quick match; anything else pays coins for the first few of a day
  roomfull boolean := false;
  samefull boolean := false;
  same     int;
  xp_was   int;
  gx_was   int;
  gc_was   bigint;
begin
  select * into cfg from public.game_reward_configs c where c.game_id = gid and c.is_active;
  if not found or not cfg.eligible then return null; end if;
  if players < cfg.min_players or coalesce(duration, 0) < cfg.min_play_seconds then return null; end if;

  -- Against the computer nothing is ever earned: a real person must have stood on the other side (docs/GAME-STATS.md).
  if not outside then
    select * into ses from public.game_sessions x where x.id = sid;
    if not found or not public._match_real(ses, uid) then return null; end if;
    quick := public._match_quick(ses, uid);
  end if;

  perform public._economy_ensure_user(uid);
  perform public._wallet_lock(uid);
  if exists (select 1 from public.reward_events e where e.source = src and e.session_id = sid and e.user_id = uid) then return null; end if;
  if outside and exists (select 1 from public.reward_events e where e.user_id = uid and e.game_id = gid and e.detail->>'match' = sid::text) then return null; end if;

  select count(*), coalesce(sum(e.xp), 0), coalesce(sum(e.coins) filter (where e.coins > 0), 0), count(*) filter (where e.detail->>'status' = 'finished')
    into booked, xp_today, coin_today, fin_today
  from public.reward_events e
  where e.user_id = uid and e.game_id = gid and e.day = today and e.source in ('racing', 'game');
  capped := cfg.daily_reward_cap is not null and booked >= cfg.daily_reward_cap;
  first := st = 'finished' and fin_today = 0 and not capped;

  for m in select xp_x100, coin_x100 from public.reward_multipliers
           where is_active and now() >= starts_at and now() < ends_at and game_id in (gid, 'global') loop
    mx := mx * m.xp_x100 / 100;
    mc := mc * m.coin_x100 / 100;
  end loop;
  mx := least(mx, mmax);
  mc := least(mc, mmax);

  -- A long game that ended early pays the coins of a short one. XP does not change.
  j := to_jsonb(cfg);
  short := cfg.short_coin_participation is not null and coalesce(duration, 0) < cfg.full_play_seconds;
  if short then
    j := j || jsonb_build_object('coin_participation', cfg.short_coin_participation, 'coin_win', coalesce(cfg.short_coin_win, 0), 'coin_rank', coalesce(cfg.short_coin_rank, 0));
  end if;
  calc := public._reward_calc(j, st, place, players, won, coalesce(units, 0), first);
  gx := (calc->>'xp')::int * mx / 100;
  gc := (calc->>'coins')::int * mc / 100;
  -- Exactly the same people again and again: after so many matches in a day the coins are halved, later there are none. XP does not change.
  grp := coalesce(ctx->>'group', (select public._players_key(s.players) from public.game_sessions s where s.id = sid));
  if grp is not null and gc > 0 then
    select count(*) into same from public.reward_events e where e.user_id = uid and e.day = today and e.source in ('racing', 'game') and e.detail->>'group' = grp;
    if same >= coalesce(public._setting('same_group_paid_games'), 1000000) then gc := 0; samefull := true;
    elsif same >= coalesce(public._setting('same_group_full_games'), 1000000) then gc := (gc + 1) / 2; halved := true;
    end if;
  end if;
  if not quick and gc > 0 and (select count(*) from public.reward_events e where e.user_id = uid and e.day = today and e.source in ('racing', 'game')
                               and e.detail->>'quick' = 'false' and e.coins > 0) >= coalesce(public._setting('room_coin_games'), 1000000) then
    gc := 0; roomfull := true;
  end if;
  if capped then
    gx := 0; gc := 0;
    insert into public.economy_flags (user_id, game_id, kind, detail) values (uid, gid, 'daily_cap_reached', jsonb_build_object('rewarded_today', booked))
    on conflict do nothing;
  end if;
  if cfg.daily_xp_cap is not null and gx > greatest(0, cfg.daily_xp_cap - xp_today) then gx := greatest(0, cfg.daily_xp_cap - xp_today); trunc := true; end if;
  if cfg.daily_coin_cap is not null and gc > greatest(0, cfg.daily_coin_cap - coin_today) then gc := greatest(0, cfg.daily_coin_cap - coin_today); trunc := true; end if;

  glx := gx * cfg.global_xp_percent / 100;
  select coalesce(sum(t.amount), 0) into g_xp_day from public.xp_transactions t
    where t.user_id = uid and t.game_id = 'global' and t.source_type = 'game_reward' and t.day = today;
  select coalesce(sum(t.amount), 0) into g_coin_day from public.wallet_transactions t
    where t.user_id = uid and t.type = 'game_reward' and t.day = today and t.amount > 0;
  if glx > greatest(0, public._setting('global_daily_xp_cap') - g_xp_day) then
    glx := greatest(0, public._setting('global_daily_xp_cap') - g_xp_day); trunc := true;
    insert into public.economy_flags (user_id, game_id, kind) values (uid, 'global', 'global_cap_reached') on conflict do nothing;
  end if;
  if gc > greatest(0, public._setting('global_daily_coin_cap') - g_coin_day) then
    gc := greatest(0, public._setting('global_daily_coin_cap') - g_coin_day); trunc := true;
    insert into public.economy_flags (user_id, game_id, kind) values (uid, 'global', 'global_cap_reached') on conflict do nothing;
  end if;
  if gx + gc >= 5000 then
    insert into public.economy_flags (user_id, game_id, kind, detail) values (uid, gid, 'big_reward', jsonb_build_object('xp', gx, 'coins', gc, 'session', sid))
    on conflict do nothing;
  end if;

  -- Game progress: counters first, then the XP (which moves the level).
  insert into public.game_player_progress (user_id, game_id) values (uid, gid) on conflict (user_id, game_id) do nothing;
  select * into gp from public.game_player_progress g where g.user_id = uid and g.game_id = gid for update;
  update public.game_player_progress g set
    games_played = g.games_played + 1,
    wins = g.wins + case when won then 1 else 0 end,
    podiums = g.podiums + case when st = 'finished' and place <= 3 then 1 else 0 end,
    win_streak = case when won then g.win_streak + 1 else 0 end,
    best_win_streak = greatest(g.best_win_streak, case when won then g.win_streak + 1 else 0 end),
    best_score = case when score is null then g.best_score else greatest(coalesce(g.best_score, score), score) end,
    last_played_at = now(), updated_at = now()
  where g.user_id = uid and g.game_id = gid;
  xr := public._xp_apply(uid, gid, gx, gid, 'game_reward', sid::text, cfg.version);
  glr := public._xp_apply(uid, 'global', glx, gid, 'game_reward', sid::text, cfg.version);
  perform public._wallet_apply(uid, gc, 'game_reward', gid, 'game:' || sid::text,
                               jsonb_build_object('session', sid, 'place', place, 'players', players, 'won', won));

  -- Play-day streak (global): any rewarded day.
  select * into p from public.reward_profiles r where r.user_id = uid for update;
  streak := case when p.last_race_day = today then greatest(p.streak_days, 1) when p.last_race_day = today - 1 then p.streak_days + 1 else 1 end;
  update public.reward_profiles set streak_days = streak, best_streak = greatest(best_streak, streak), last_race_day = today, updated_at = now()
  where user_id = uid;

  -- Which item was used (a car): usage statistics for "win with this car".
  used_item := ctx->>'item_id';
  if used_item is not null and exists (select 1 from public.game_items i where i.id = used_item and i.game_id = gid) then
    insert into public.game_item_usage as u (user_id, item_id, game_id, games, wins) values (uid, used_item, gid, 1, case when won then 1 else 0 end)
    on conflict (user_id, item_id) do update set games = u.games + 1, wins = u.wins + excluded.wins;
  end if;

  select r.xp into xp_was from public.reward_profiles r where r.user_id = uid;
  select g.xp into gx_was from public.game_player_progress g where g.user_id = uid and g.game_id = gid;
  select w.earned_play into gc_was from public.wallets w where w.user_id = uid;
  after := public._economy_after_reward(uid, gid, gx, glx, gc, won, st, ctx);

  -- The rankings are for quick matches: what came from elsewhere is noted beside the sums, what the match unlocked with it.
  if not quick then
    update public.reward_profiles r set room_xp = r.room_xp + glx + r.xp - xp_was where r.user_id = uid;
    update public.wallets w set room_coins = w.room_coins + gc + w.earned_play - gc_was where w.user_id = uid;
    update public.game_player_progress g set room_xp = g.room_xp + gx + g.xp - gx_was, room_wins = g.room_wins + case when won then 1 else 0 end where g.user_id = uid and g.game_id = gid;
    update public.weekly_progress w set room_xp = w.room_xp + case when w.game_id = gid then gx else glx end, room_wins = w.room_wins + case when won then 1 else 0 end, room_coins = w.room_coins + gc
      where w.user_id = uid and w.game_id in (gid, 'global') and w.week_key = public._economy_week(today);
    update public.season_progress q set room_xp = q.room_xp + case when q.game_id = gid then gx else glx end, room_wins = q.room_wins + case when won then 1 else 0 end, room_coins = q.room_coins + gc
      where q.user_id = uid and q.game_id in (gid, 'global') and exists (select 1 from public.seasons z where z.id = q.season_id and z.status = 'active' and z.starts_at <= now() and z.ends_at > now());
  end if;

  detail := coalesce(ctx, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('group', grp, 'match', case when outside then sid end,
    'short', case when short then true end, 'halved', case when halved then true end)) || jsonb_build_object(
    'quick', quick, 'room_full', roomfull, 'same_full', samefull, 'game_id', gid, 'status', st, 'place', place, 'drivers', players, 'won', won, 'first_today', first, 'capped', capped, 'truncated', trunc,
    'streak', streak, 'config_version', cfg.version, 'game_xp', gx, 'global_xp', glx,
    'xp_x100', mx, 'coin_x100', mc,
    'level_before', coalesce((xr->>'level_before')::int, gp.level), 'level_after', coalesce((xr->>'level_after')::int, gp.level),
    'global_level_before', coalesce((glr->>'level_before')::int, public._scope_level(uid, 'global')),
    'global_level_after', coalesce((glr->>'level_after')::int, public._scope_level(uid, 'global')),
    'items', coalesce(after->'items', '[]'::jsonb), 'achievements', coalesce(after->'achievements', '[]'::jsonb));
  insert into public.reward_events (user_id, source, session_id, xp, coins, day, detail, game_id, config_version, global_xp)
  values (uid, src, case when outside then null else sid end, gx, gc, today, detail, gid, cfg.version, glx);
  return detail;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Rankings: quick matches only (and everything from before)
-- ---------------------------------------------------------------------------
create or replace function public.leaderboard_get(scope text, board text default 'xp', period text default 'all', lim integer default 50, off integer default 0)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._game_me();
  src  text;
  col  text;
  n    int := greatest(1, least(coalesce(lim, 50), 100));
  o    int := greatest(0, coalesce(off, 0));
  wk   text := public._economy_week(public._economy_day());
  sid  text;
  entries jsonb;
  my_value bigint;
  my_rank  int;
begin
  perform public._check_rate('economy_read');
  if not exists (select 1 from public.economy_scopes s where s.id = scope) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if board not in ('xp', 'wins', 'coins') or period not in ('all', 'week', 'season') then raise exception 'invalid_board' using errcode = 'P0001'; end if;
  perform public._seasons_roll();
  col := case board when 'xp' then 'xp - room_xp' when 'wins' then 'wins - room_wins' else 'coins_earned - room_coins' end;
  if period = 'all' then
    if scope = 'global' and board = 'xp' then
      src := 'select user_id, (xp - room_xp)::bigint as value, public._reward_level(xp) as lvl from public.reward_profiles';
    elsif scope = 'global' and board = 'coins' then
      src := 'select user_id, (earned_play - room_coins)::bigint as value, null::int as lvl from public.wallets';
    elsif scope <> 'global' and board = 'xp' then
      src := format('select user_id, (xp - room_xp)::bigint as value, level as lvl from public.game_player_progress where game_id = %L', scope);
    elsif scope <> 'global' and board = 'wins' then
      src := format('select user_id, (wins - room_wins)::bigint as value, level as lvl from public.game_player_progress where game_id = %L', scope);
    else
      raise exception 'invalid_board' using errcode = 'P0001';
    end if;
  elsif period = 'week' then
    src := format('select user_id, (%s)::bigint as value, null::int as lvl from public.weekly_progress where game_id = %L and week_key = %L', col, scope, wk);
  else
    select s.id into sid from public.seasons s where s.game_id = scope and s.status = 'active';
    if sid is null then
      return jsonb_build_object('scope', scope, 'board', board, 'period', period, 'season', null, 'entries', '[]'::jsonb, 'me', null);
    end if;
    src := format('select user_id, (%s)::bigint as value, null::int as lvl from public.season_progress where season_id = %L', col, sid);
  end if;
  execute format($q$
    select coalesce(jsonb_agg(jsonb_build_object('rank', t.rank, 'user', public._game_profile(t.user_id), 'value', t.value, 'level', t.lvl) order by t.rank), '[]'::jsonb)
    from (select s.user_id, s.value, s.lvl, (%s + row_number() over (order by s.value desc, s.user_id))::int as rank
          from (select * from (%s) q where q.value > 0 order by q.value desc, q.user_id limit %s offset %s) s) t$q$, o, src, n, o) into entries;
  execute format('select value from (%s) q where q.user_id = %L', src, me) into my_value;
  if coalesce(my_value, 0) > 0 then
    execute format('select count(*) + 1 from (%s) q where q.value > %s or (q.value = %s and q.user_id < %L)', src, my_value, my_value, me) into my_rank;
  end if;
  return jsonb_build_object('scope', scope, 'board', board, 'period', period, 'season', sid, 'week', case when period = 'week' then wk end,
                            'entries', entries, 'me', case when my_rank is null then null else jsonb_build_object('rank', my_rank, 'value', my_value) end);
end;
$$;

create or replace function public._season_close(sid text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.seasons;
  r record;
begin
  update public.seasons set status = 'ended' where id = sid and status = 'active' returning * into s;
  if not found then return; end if;
  -- The final ranking is archived (kept forever); items and coins already earned are never touched.
  insert into public.season_results (season_id, user_id, game_id, rank, xp, wins)
  select p.season_id, p.user_id, p.game_id, (row_number() over (order by p.xp - p.room_xp desc, p.wins - p.room_wins desc, p.user_id))::int, p.xp - p.room_xp, p.wins - p.room_wins
  from public.season_progress p where p.season_id = sid and p.xp - p.room_xp > 0
  on conflict (season_id, user_id) do nothing;
  -- Rewards by rank band, booked once per user (idempotency keys), in user-id order (the same lock order as gifts: no deadlocks).
  for r in
    select x.user_id, x.rank, w.coins, w.xp, w.item_id
    from public.season_results x join public.season_rewards w on w.season_id = x.season_id and x.rank between w.rank_from and w.rank_to
    where x.season_id = sid and x.rewarded_at is null
    order by x.user_id
  loop
    perform public._economy_ensure_user(r.user_id);
    perform public._wallet_apply(r.user_id, r.coins, 'season_reward', s.game_id, 'season:' || sid, jsonb_build_object('season', sid, 'rank', r.rank));
    perform public._xp_pair(r.user_id, s.game_id, r.xp, 'season_reward', 'season:' || sid);
    if r.item_id is not null then perform public._item_grant(r.user_id, r.item_id, 'event', 'season:' || sid); end if;
    update public.season_results set rewarded_at = now() where season_id = sid and user_id = r.user_id;
  end loop;
end;
$$;

create or replace function public.game_leaderboard(game text default null, period text default 'all', scope text default 'global', lim integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  since timestamptz := case period when 'week' then now() - interval '7 days' when 'month' then now() - interval '30 days' else '-infinity'::timestamptz end;
begin
  if period not in ('all', 'week', 'month') or scope not in ('global', 'friends') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('rank', t.rk, 'user', public._game_profile(t.user_id), 'user_id', t.user_id,
                                                       'total_score', t.total, 'wins', t.wins, 'games', t.games, 'is_me', t.user_id = me) order by t.rk, t.user_id), '[]'::jsonb)
    from (
      select x.user_id, sum(x.score)::int as total, count(*) filter (where x.outcome = 'win')::int as wins, count(*)::int as games,
             rank() over (order by sum(x.score) desc) as rk
      from public.player_matches x
      where x.ranked and (game is null or x.game_id = game) and x.played_at >= since
        and not public.is_blocked_between(me, x.user_id)
        and (scope = 'global' or x.user_id = me or public.are_friends(me, x.user_id))
      group by x.user_id
      order by sum(x.score) desc
      limit greatest(1, least(coalesce(lim, 50), 100))
    ) t);
end;
$$;

create or replace function public.okey_leaderboard(period text default 'all', scope text default 'global', lim integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  since timestamptz := case period when 'week' then now() - interval '7 days' when 'month' then now() - interval '30 days' else '-infinity'::timestamptz end;
begin
  if period not in ('all', 'week', 'month') or scope not in ('global', 'friends') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('rank', t.rk, 'user', public._game_profile(t.user_id), 'user_id', t.user_id,
                                                       'total_score', t.wins, 'wins', t.wins, 'games', t.games, 'is_me', t.user_id = me) order by t.rk, t.user_id), '[]'::jsonb)
    from (
      select p.user_id, count(*) filter (where p.outcome = 'win')::int as wins, count(*)::int as games,
             rank() over (order by count(*) filter (where p.outcome = 'win') desc, count(*) asc) as rk
        from public.player_matches p
       where p.game_id = 'okey' and p.ranked and p.played_at >= since
         and (p.user_id = me or not public.is_blocked_between(me, p.user_id))
         and (scope = 'global' or p.user_id = me or public.are_friends(me, p.user_id))
       group by p.user_id
       order by wins desc, games asc
       limit greatest(1, least(coalesce(lim, 50), 100))
    ) t);
end;
$$;

-- ---------------------------------------------------------------------------
-- The list older apps ask for: without matches against the computer
-- ---------------------------------------------------------------------------
create or replace function public.game_history(lim integer default 30, before_time timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'session_id', x.session_id, 'game_id', x.game_id, 'room_id', x.room_id, 'room_name', r.name,
      'score', x.score, 'rank', x.rank, 'outcome', x.outcome, 'duration_seconds', x.duration_seconds, 'played_at', x.created_at,
      'opponents', (select coalesce(jsonb_agg(jsonb_build_object('user', public._game_profile(o.user_id), 'score', o.score, 'rank', o.rank) order by o.rank), '[]'::jsonb)
                    from public.game_results o where o.session_id = x.session_id and o.user_id <> me)
    ) order by x.created_at desc), '[]'::jsonb)
    from (select * from public.game_results y where y.user_id = me and (before_time is null or y.created_at < before_time)
             and not exists (select 1 from public.player_matches m where m.match_id = y.session_id and m.user_id = me and not m.real)
          order by y.created_at desc limit greatest(1, least(coalesce(lim, 30), 100))) x
    join public.game_rooms r on r.id = x.room_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- The bond of two friends
-- ---------------------------------------------------------------------------
create or replace function public._bond_matches(me uuid, other uuid)
returns table (session_id uuid, game_id text, played_at timestamptz, versus text, points integer, total integer)
language sql stable security definer set search_path = '' as $$
  with shared as (
    select a.session_id, a.game_id, a.created_at, public._game_versus(a.outcome, a.rank, b.outcome, b.rank) as versus,
           not (coalesce((a.metadata ->> 'left')::boolean, false) or coalesce((b.metadata ->> 'left')::boolean, false)) as stayed
      from public.game_results a join public.game_results b on b.session_id = a.session_id and b.user_id = other
     where a.user_id = me
       -- side by side against the computer only: no points (matches from before this rule keep theirs)
       and not exists (select 1 from public.player_matches m where m.match_id = a.session_id and m.user_id = me and not m.real and not m.before)
  ), daily as (
    select s.*, s.stayed and row_number() over (partition by s.stayed, (s.created_at at time zone 'Europe/Istanbul')::date order by s.created_at, s.session_id) <= 10 as counts
      from shared s
  ), scored as (
    select d.*, case when not d.counts then 0
        else 10 + case when d.versus = 'together' then 5 else 0 end
                + case when row_number() over (partition by d.counts, d.game_id order by d.created_at, d.session_id) = 1 then 5 else 0 end end as pts
      from daily d
  )
  select x.session_id, x.game_id, x.created_at, x.versus, x.pts, (sum(x.pts) over (order by x.created_at, x.session_id))::integer from scored x;
$$;

-- ---------------------------------------------------------------------------
-- The boards at the tables of the venues
-- ---------------------------------------------------------------------------
create or replace function public._place_result() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g public.game_rooms; m text; val integer; w date; was uuid; is_now uuid; low boolean;
begin
  select * into g from public.game_rooms where id = new.room_id;
  if g.place is null or g.spot is null then return null; end if;
  if coalesce((new.metadata ->> 'left')::boolean, false) then return null; end if;
  if exists (select 1 from public.player_matches m where m.match_id = new.session_id and m.user_id = new.user_id and not m.real) then return null; end if;
  select s.metric into m from public.place_spots s where s.venue_id = g.place and s.spot = g.spot;
  if m is null then return null; end if;
  -- a host may change the settings at the table; a best time or score counts with the machine's own settings only
  if m <> 'wins' and g.settings is distinct from public._game_settings(g.game_id, (select s.settings from public.place_spots s where s.venue_id = g.place and s.spot = g.spot)) then return null; end if;
  low := m = 'time';
  if m = 'wins' then
    if new.outcome <> 'win' then return null; end if;
    w := public._place_week(); val := 1;
  else
    w := date '1970-01-01';
    if m = 'time' then select (s.state -> 'runs' -> new.user_id::text ->> 'time_ms')::integer into val from public.game_sessions s where s.id = new.session_id;
    else val := new.score; end if;
    if val is null or val <= 0 then return null; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('place_record:' || g.place || ':' || g.game_id, 0));
  was := public._place_first(g.place, g.game_id, w, low);
  insert into public.place_records as r (venue_id, game_id, week, user_id, value) values (g.place, g.game_id, w, new.user_id, val)
  on conflict (venue_id, game_id, week, user_id) do update set
    value = case when m = 'wins' then r.value + 1 when low then least(r.value, excluded.value) else greatest(r.value, excluded.value) end,
    at = case when m = 'wins' or (low and excluded.value < r.value) or (not low and excluded.value > r.value) then now() else r.at end;
  is_now := public._place_first(g.place, g.game_id, w, low);
  if was is not null and is_now is distinct from was and is_now = new.user_id and not public.is_blocked_between(was, is_now) then
    perform public._notify(was, 'place_record_beaten', jsonb_build_object('venue_id', g.place, 'game_id', g.game_id, 'metric', m, 'actor_id', is_now,
        'name', (select coalesce(nullif(p.display_name, ''), p.username) from public.profiles p where p.id = is_now)),
      'place:' || g.place || ':' || g.game_id || ':' || new.session_id::text);
  end if;
  return null;
exception when others then return null; -- a finished match is never lost over a board
end;
$$;

-- ---------------------------------------------------------------------------
-- What a visitor of a profile sees of the games
-- ---------------------------------------------------------------------------
create or replace function public.economy_public_profile(target uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  p  public.reward_profiles;
  sees boolean;
begin
  if target is distinct from me and not public.can_view_profile(target) then return null; end if;
  sees := public.can_view_game_stats(target);
  select * into p from public.reward_profiles where user_id = target;
  return jsonb_build_object(
    'level', public._reward_level(coalesce(p.xp, 0)), 'xp', coalesce(p.xp, 0),
    'worn', (select coalesce(jsonb_object_agg(e.slot, e.item_id), '{}'::jsonb) from public.game_equipped_items e where e.user_id = target and e.game_id = 'global'),
    'careers', (select coalesce(jsonb_agg(jsonb_build_object('game_id', g.game_id, 'level', g.level, 'xp', g.xp, 'games', g.games_played, 'wins', g.wins) order by g.xp desc), '[]'::jsonb)
                from public.game_player_progress g where sees and g.user_id = target and g.games_played > 0),
    'showcase', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'game_id', i.game_id, 'category', i.category_id, 'rarity', i.rarity, 'meta', i.meta) order by s.slot), '[]'::jsonb)
                 from public.profile_showcase s join public.game_items i on i.id = s.item_id where s.user_id = target),
    'rare', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'rarity', i.rarity, 'meta', i.meta) order by i.rarity desc, i.id), '[]'::jsonb)
             from (select i2.* from public.game_item_ownership o join public.game_items i2 on i2.id = o.item_id
                   where o.user_id = target and i2.rarity in ('epic', 'legendary') and i2.category_id like '%badge%' limit 12) i),
    'stats', sees,
    'achievements', (select count(*) from public.user_achievements a where sees and a.user_id = target and a.unlocked_at is not null));
end;
$$;

-- ---------------------------------------------------------------------------
-- A sign for the staff: wins that go round. Nobody is punished by it.
-- ---------------------------------------------------------------------------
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
  -- The same people, many very short matches in a day, and the wins go round evenly.
  with w as (
    select m.user_id, m.game_id, m.grp, count(*) as n, count(*) filter (where m.outcome = 'win') as won, avg(m.seconds) as secs, bool_or(m.outcome = 'draw') as drawn
      from public.player_matches m where m.real and not m.before and m.grp is not null and m.played_at > now() - interval '1 day' group by m.user_id, m.game_id, m.grp
  ), g as (
    select w.game_id, w.grp from w group by w.game_id, w.grp
    having count(*) >= 2 and min(w.n) >= coalesce(public._limit('sec_arranged'), 10) and max(w.won) - min(w.won) <= 1 and min(w.won) > 0 and not bool_or(w.drawn)
       and avg(w.secs) <= 2 * coalesce((select max(c.min_play_seconds) from public.game_reward_configs c where c.game_id = w.game_id and c.is_active), 60)
  )
  insert into public.security_events (kind, severity, user_id, resource_kind, resource_id, detail, dedupe_key)
  select 'game_cheating', 'low', w.user_id, 'user', w.user_id::text, jsonb_build_object('sign', 'arranged', 'count', w.n, 'game_id', w.game_id),
         'arranged:' || w.user_id::text || ':' || w.game_id || ':' || md5(w.grp) || ':' || daykey
    from w join g on g.game_id = w.game_id and g.grp = w.grp
  on conflict (dedupe_key) do nothing;
$$;
