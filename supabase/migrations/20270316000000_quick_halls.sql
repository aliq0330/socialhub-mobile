-- The hall of a quick match (docs/GAME-HALLS.md), for the ten games of the arena server.
--
-- A quick match has no owner: nobody starts it, changes it or sends anybody away. The hall opens when two people search, waits (two minutes, three in
-- Gemideki Hain) and then asks everybody whether to begin with the computer, without it, or to wait a minute more. Alone in the hall nothing runs: the
-- time begins again when somebody comes. A room made with friends has its owner, and is asked only when the owner starts it with places left empty.
--
-- Nothing here has a clock of its own: every look into the room (`game_state`, by everybody in the hall every few seconds) carries it on (`_hall_tick`).
-- Lock order: my own participant row -> the room; `game_halls` and `game_hall_votes` are only written under the lock of their room.

-- ---------------------------------------------------------------- what is set, what is asked, what was
create table if not exists public.game_hall_conf (
  game_id   text primary key references public.games(id) on delete cascade,
  wait_s    integer not null default 120 check (wait_s between 30 and 300),
  extra_s   integer not null default 60 check (extra_s between 30 and 300),
  extras    integer not null default 2 check (extras between 0 and 5),
  vote_s    integer not null default 15 check (vote_s between 10 and 30),
  open_at   integer not null default 2 check (open_at between 2 and 8),
  alone_s   integer not null default 120 check (alone_s between 30 and 300),
  plain_min integer not null default 2,
  fill_to   integer not null
);
comment on table public.game_hall_conf is 'Games whose quick match has a hall: first wait, one more wait and how often, length of the vote, people who open a hall, when somebody alone is asked, fewest people without the computer, seats filled with it.';
insert into public.game_hall_conf (game_id, wait_s, plain_min, fill_to) values
  ('hockey', 120, 2, 2), ('headball', 120, 2, 2), ('korebe', 120, 4, 5), ('starship', 180, 5, 7), ('dragon', 120, 2, 8), ('hideseek', 120, 2, 8),
  ('giantball', 120, 2, 8), ('dodgeball', 120, 2, 8), ('copsrobbers', 120, 2, 8), ('balloons', 120, 2, 8)
on conflict (game_id) do nothing;

create table if not exists public.game_halls (
  room_id   uuid primary key references public.game_rooms(id) on delete cascade,
  kind      text not null check (kind in ('quick', 'own')),
  phase     text not null default 'alone' check (phase in ('alone', 'wait', 'vote')),
  until     timestamptz,
  round     integer not null default 1,
  base      jsonb not null,
  opened_at timestamptz not null default now()
);
comment on table public.game_halls is 'What a waiting room waits for. quick = nobody owns it; own = the vote after the owner pressed start. base = the settings before the start wrote its seats into them.';

create table if not exists public.game_hall_votes (
  room_id uuid not null references public.game_halls(room_id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  choice  text not null check (choice in ('bots', 'plain', 'more')),
  primary key (room_id, user_id)
);

-- What happened, without names: for the statistics of the staff panel.
create table if not exists public.game_hall_log (
  id      bigint generated always as identity primary key,
  game_id text not null references public.games(id) on delete cascade,
  room_id uuid,
  kind    text not null check (kind in ('start', 'vote', 'left', 'lost')),
  data    jsonb not null default '{}'::jsonb,
  at      timestamptz not null default now()
);
create index if not exists game_hall_log_at on public.game_hall_log (at);
create index if not exists game_halls_quick on public.game_halls (kind) where kind = 'quick';

alter table public.game_hall_conf enable row level security;
alter table public.game_halls enable row level security;
alter table public.game_hall_votes enable row level security;
alter table public.game_hall_log enable row level security;
revoke all on public.game_hall_conf, public.game_halls, public.game_hall_votes, public.game_hall_log from public, anon, authenticated;

alter table public.game_matchmaking_queue add column if not exists seen_at timestamptz not null default now();

-- ---------------------------------------------------------------- the hall
/* Seats this match has with the computer in it. */
create or replace function public._hall_figures(gid text, s jsonb, quick boolean, n int) returns int
language sql stable security definer set search_path = '' as $$
  select greatest(n, case
    when quick or not (s ? 'company' or gid = 'dodgeball') then c.fill_to
    when gid = 'dodgeball' then coalesce((s->>'size')::int, 4) * 2
    else (s->>'company')::int end)
  from public.game_hall_conf c where c.game_id = gid;
$$;

/* May this many people play without the computer? People against the computer never can. */
create or replace function public._hall_plain(gid text, s jsonb, n int) returns boolean
language sql stable security definer set search_path = '' as $$
  select n >= c.plain_min and coalesce(s->>'sides', '') <> 'together' from public.game_hall_conf c where c.game_id = gid;
$$;

/* Is a room of friends asked before it starts? Only when there is something to choose. */
create or replace function public._hall_ask(r public.game_rooms, n int) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(r.sides is null and public._hall_figures(r.game_id, r.settings, false, n) > n and public._hall_plain(r.game_id, r.settings, n), false);
$$;

/* The people who play: here, and they said so. */
create or replace function public._hall_count(rid uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.game_room_participants p where p.room_id = rid and p.status = 'joined' and p.role = 'player' and p.is_ready;
$$;

/* The answers there are now. */
create or replace function public._hall_options(r public.game_rooms, h public.game_halls, n int) returns text[]
language sql stable security definer set search_path = '' as $$
  select array['bots'] || case when public._hall_plain(r.game_id, r.settings, n) then array['plain'] else '{}'::text[] end
      || case when h.kind = 'quick' and h.round <= c.extras then array['more'] else '{}'::text[] end
  from public.game_hall_conf c where c.game_id = r.game_id;
$$;

/* Somebody came, went or said that they play on. The caller holds the lock of the room. */
create or replace function public._hall_people(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  h public.game_halls;
  r public.game_rooms;
  n int;
begin
  select * into r from public.game_rooms x where x.id = rid;
  select * into h from public.game_halls x where x.room_id = rid;
  if h.room_id is null or r.status <> 'waiting' then return; end if;
  delete from public.game_hall_votes v where v.room_id = rid
     and not exists (select 1 from public.game_room_participants p where p.room_id = rid and p.user_id = v.user_id and p.status = 'joined' and p.role = 'player' and p.is_ready);
  n := public._hall_count(rid);
  if h.kind = 'own' then
    -- too few, somebody not ready, or nothing left to choose: the owner starts again
    if not public._hall_ask(r, n) or n < r.min_players
       or exists (select 1 from public.game_room_participants p where p.room_id = rid and p.status = 'joined' and p.role = 'player' and not p.is_ready) then
      delete from public.game_halls x where x.room_id = rid;
    end if;
  elsif n < 2 then
    delete from public.game_hall_votes v where v.room_id = rid;
    update public.game_halls x set phase = 'alone', until = null, round = 1 where x.room_id = rid and x.phase <> 'alone';
  elsif h.phase = 'alone' then
    update public.game_halls x set phase = 'wait', round = 1, until = now() + make_interval(secs => (select c.wait_s from public.game_hall_conf c where c.game_id = r.game_id)) where x.room_id = rid;
  end if;
end;
$$;

/* Who comes into a quick hall plays: that is what they searched for. */
create or replace function public._hall_in() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'joined' and new.role = 'player' and (tg_op = 'INSERT' or old.status <> 'joined')
     and exists (select 1 from public.game_halls h join public.game_rooms r on r.id = h.room_id where h.room_id = new.room_id and h.kind = 'quick' and r.status = 'waiting') then
    new.is_ready := true;
  end if;
  return new;
end;
$$;
drop trigger if exists game_participants_hall_in on public.game_room_participants;
create trigger game_participants_hall_in before insert or update of status on public.game_room_participants for each row execute function public._hall_in();

create or replace function public._hall_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  select h.kind into k from public.game_halls h where h.room_id = new.room_id;
  if k is null then return null; end if;
  if tg_op = 'UPDATE' and new.status = old.status and new.role = old.role and new.is_ready = old.is_ready then return null; end if;
  perform 1 from public.game_rooms r where r.id = new.room_id for update;
  if k = 'quick' and tg_op = 'UPDATE' and old.status = 'joined' and new.status = 'left' then
    insert into public.game_hall_log (game_id, room_id, kind)
    select r.game_id, r.id, case when old.last_seen_at < now() - interval '20 seconds' then 'lost' else 'left' end from public.game_rooms r where r.id = new.room_id and r.status = 'waiting';
  end if;
  perform public._hall_people(new.room_id);
  return null;
end;
$$;
drop trigger if exists game_participants_hall on public.game_room_participants;
create trigger game_participants_hall after insert or update of status, role, is_ready on public.game_room_participants for each row execute function public._hall_changed();

/* The match begins. The seats go into the settings of the room, where the game's server reads them; `base` keeps what was there. */
create or replace function public._hall_start(rid uuid, bots boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r       public.game_rooms;
  h       public.game_halls;
  s       public.game_sessions;
  players uuid[];
  votes   jsonb;
  n       int;
  n2      int;
  more    jsonb := '{}'::jsonb;
begin
  select * into r from public.game_rooms x where x.id = rid;
  select * into h from public.game_halls x where x.room_id = rid;
  select coalesce(jsonb_object_agg(v.choice, v.n), '{}'::jsonb) into votes from (select x.choice, count(*) as n from public.game_hall_votes x where x.room_id = rid group by x.choice) v;
  -- a chip table: who can no longer pay does not play on, and the others wait for somebody who can
  if r.stake > 0 then
    update public.game_room_participants p set is_ready = false where p.room_id = rid and p.status = 'joined' and p.role = 'player' and p.is_ready and public._chips_refusal(p.user_id, r.game_id, r.stake) is not null;
    if found then perform public._game_emit(rid, 'lobby'); return; end if;
  end if;
  -- whoever has not said that they play on is not taken along
  update public.game_room_participants p set status = 'left', left_at = now() where p.room_id = rid and p.status = 'joined' and p.role = 'player' and not p.is_ready;
  select coalesce(array_agg(p.user_id order by p.joined_at, p.user_id), '{}'::uuid[]) into players from public.game_room_participants p where p.room_id = rid and p.status = 'joined' and p.role = 'player';
  n := cardinality(players);
  if n < greatest(2, r.min_players) then return; end if;
  n2 := case when bots then public._hall_figures(r.game_id, r.settings, h.kind = 'quick', n) else n end;
  if r.game_id in ('korebe', 'starship', 'dragon') then
    more := jsonb_build_object('company', n2);
  elsif n2 between 3 and 8 or n2 = 2 and r.max_players > 2 then
    -- one here, one there: five people are three against two, and with the computer there are people on both sides
    more := jsonb_build_object('plan', (select string_agg((i % 2)::text, '' order by i) from generate_series(0, n2 - 1) i));
  end if;
  update public.game_rooms x set settings = h.base || more where x.id = rid returning * into r;
  insert into public.game_sessions (room_id, game_id, players, state, phase, version)
  values (rid, r.game_id, players, jsonb_build_object('settings', r.settings), 'start', 0) returning * into s;
  update public.game_rooms x set status = 'in_progress', updated_at = now(), last_activity_at = now() where x.id = rid;
  update public.game_invitations i set status = 'expired' where i.room_id = rid and i.status = 'pending';
  perform public._game_apply(s, public._game_dispatch(s, 'init', r.host_id, '{}'::jsonb), r.host_id, null);
  insert into public.game_hall_log (game_id, room_id, kind, data) values (r.game_id, rid, 'start', jsonb_build_object('hall', h.kind, 'people', n,
    'figures', n2, 'round', h.round, 'waited', round(extract(epoch from now() - h.opened_at))::int, 'votes', votes));
  delete from public.game_hall_votes v where v.room_id = rid;
  update public.game_halls x set phase = 'alone', until = null, round = 1 where x.room_id = rid;
end;
$$;

/* Carries the hall on: takes out who has gone, counts the votes, asks, starts. Safe to call by everybody at any time. */
create or replace function public._hall_tick(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  h     public.game_halls;
  r     public.game_rooms;
  c     public.game_hall_conf;
  u     uuid;
  nh    uuid;
  n     int;
  gone  boolean := false;
  full_ boolean;
  opts  text[];
  vb    int; vp int; vm int;
begin
  -- a look without a lock: most calls have nothing to do
  select * into h from public.game_halls x where x.room_id = rid;
  if h.room_id is null then return; end if;
  select * into r from public.game_rooms x where x.id = rid;
  if r.status <> 'waiting' then return; end if;
  n := public._hall_count(rid);
  if (h.until is null or h.until > now()) and not (h.kind = 'quick' and n >= r.max_players)
     and not (h.kind = 'quick' and exists (select 1 from public.game_room_participants p where p.room_id = rid and p.status = 'joined' and p.last_seen_at < now() - interval '20 seconds')) then return; end if;

  select * into r from public.game_rooms x where x.id = rid for update;
  if r.status <> 'waiting' then return; end if;
  if h.kind = 'quick' then
    for u in select p.user_id from public.game_room_participants p where p.room_id = rid and p.status = 'joined' and p.last_seen_at < now() - interval '20 seconds' for update skip locked loop
      update public.game_room_participants p set status = 'left', left_at = now(), is_ready = false where p.room_id = rid and p.user_id = u;
      gone := true;
    end loop;
    if gone then
      if not exists (select 1 from public.game_room_participants p where p.room_id = rid and p.status = 'joined' and p.role = 'player') then
        update public.game_rooms x set status = 'cancelled', updated_at = now() where x.id = rid;
        perform public._game_emit(rid, 'lobby');
        return;
      end if;
      if not exists (select 1 from public.game_room_participants p where p.room_id = rid and p.user_id = r.host_id and p.status = 'joined') then
        nh := public._game_pick_host(rid, r.host_id);
        update public.game_rooms x set host_id = coalesce(nh, x.host_id), updated_at = now() where x.id = rid returning * into r;
      end if;
      perform public._game_emit(rid, 'lobby');
    end if;
  end if;

  select * into h from public.game_halls x where x.room_id = rid;
  if h.room_id is null then return; end if;
  select * into c from public.game_hall_conf x where x.game_id = r.game_id;
  n := public._hall_count(rid);
  full_ := h.kind = 'quick' and n >= r.max_players;
  if n < 2 or not full_ and (h.until is null or h.until > now()) then return; end if;
  -- somebody was found a moment ago and has not opened the room yet: they come, or are taken out after twenty seconds
  if h.kind = 'quick' and exists (select 1 from public.game_room_participants p where p.room_id = rid and p.status = 'joined' and p.role = 'player' and p.is_ready and p.last_seen_at <= p.joined_at) then return; end if;
  if full_ then
    perform public._hall_start(rid, false);
    return;
  end if;
  opts := public._hall_options(r, h, n);
  if h.phase = 'wait' then
    if cardinality(opts) = 1 then perform public._hall_start(rid, true); return; end if;
    delete from public.game_hall_votes v where v.room_id = rid;
    update public.game_halls x set phase = 'vote', until = now() + make_interval(secs => c.vote_s) where x.room_id = rid;
    perform public._game_emit(rid, 'lobby');
  elsif h.phase = 'vote' then
    select count(*) filter (where v.choice = 'bots' or v.choice <> all (opts)), count(*) filter (where v.choice = 'plain' and 'plain' = any (opts)), count(*) filter (where v.choice = 'more' and 'more' = any (opts))
      into vb, vp, vm from public.game_hall_votes v where v.room_id = rid;
    insert into public.game_hall_log (game_id, room_id, kind, data) values (r.game_id, rid, 'vote', jsonb_build_object('hall', h.kind, 'people', n, 'round', h.round, 'bots', vb, 'plain', vp, 'more', vm));
    -- begin or wait first; then with or without the computer. Even votes begin, and begin with it.
    if vm > vb + vp then
      delete from public.game_hall_votes v where v.room_id = rid;
      update public.game_halls x set phase = 'wait', round = h.round + 1, until = now() + make_interval(secs => c.extra_s) where x.room_id = rid;
      perform public._game_emit(rid, 'lobby');
    else
      perform public._hall_start(rid, vp <= vb);
    end if;
  end if;
end;
$$;

/* My answer; it can be changed until the time is up, and the last one closes the vote. */
create or replace function public.game_hall_vote(room uuid, choice text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  r  public.game_rooms;
  h  public.game_halls;
  n  int;
begin
  perform public._check_rate('game_action');
  select * into r from public.game_rooms x where x.id = room for update;
  select * into h from public.game_halls x where x.room_id = room;
  if r.id is null or h.room_id is null or not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined' and p.role = 'player' and p.is_ready) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if r.status <> 'waiting' or h.phase <> 'vote' or h.until <= now() then raise exception 'too_late' using errcode = 'P0001'; end if;
  n := public._hall_count(room);
  if choice is null or not (choice = any (public._hall_options(r, h, n))) then raise exception 'invalid_action' using errcode = 'P0001'; end if;
  insert into public.game_hall_votes as v (room_id, user_id, choice) values (room, me, game_hall_vote.choice) on conflict (room_id, user_id) do update set choice = excluded.choice;
  if (select count(*) from public.game_hall_votes v where v.room_id = room) >= n then
    update public.game_halls x set until = now() where x.room_id = room;
    perform public._hall_tick(room);
  end if;
  perform public._game_emit(room, 'lobby');
end;
$$;

/* What the hall shows. How many chose what, and who has answered; not who chose what. */
create or replace function public._hall_json(r public.game_rooms) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('hall', jsonb_build_object('kind', h.kind, 'phase', h.phase, 'until', h.until, 'round', h.round,
      'options', case when h.phase = 'vote' then to_jsonb(public._hall_options(r, h, public._hall_count(r.id))) else '[]'::jsonb end,
      'figures', public._hall_figures(r.game_id, r.settings, h.kind = 'quick', public._hall_count(r.id)),
      'votes', (select coalesce(jsonb_object_agg(v.choice, v.n), '{}'::jsonb) from (select x.choice, count(*) as n from public.game_hall_votes x where x.room_id = r.id group by x.choice) v),
      'voted', (select coalesce(jsonb_agg(x.user_id), '[]'::jsonb) from public.game_hall_votes x where x.room_id = r.id),
      'mine', (select x.choice from public.game_hall_votes x where x.room_id = r.id and x.user_id = auth.uid())))
    from public.game_halls h where h.room_id = r.id and r.status in ('waiting', 'completed')), '{}'::jsonb);
$$;


-- ---------------------------------------------------------------- the search: it lasts as long as somebody looks at it

create or replace function public._game_queue_json(q game_matchmaking_queue)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case when q.id is null then null else jsonb_build_object('id', q.id, 'game_id', q.game_id, 'status', q.status, 'room_id', q.room_id,
    'queued_at', q.queued_at, 'skill', q.skill, 'stake', q.stake,
    'alone_s', coalesce((select c.alone_s from public.game_hall_conf c where c.game_id = q.game_id), 120)) end;
$function$;

create or replace function public._game_queue_enter(game text, entry integer, choice text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me  uuid := public._game_me();
  q   public.game_matchmaking_queue;
  why text;
  w   jsonb;
begin
  perform public._check_rate('game_queue');
  if not exists (select 1 from public.games g where g.id = game and g.is_active) then raise exception 'unknown_game' using errcode = 'P0001'; end if;
  w := public._game_wish(game, choice);
  if entry > 0 then
    perform public._chips_recover(me, game);
    why := public._chips_refusal(me, game, entry);
    if why is not null then raise exception '%', why using errcode = 'P0001'; end if;
  end if;
  update public.game_matchmaking_queue set status = 'expired' where status = 'waiting' and seen_at < now() - interval '20 seconds';
  select * into q from public.game_matchmaking_queue where user_id = me and status = 'waiting';
  if found and (q.game_id <> game or q.stake <> entry or q.wish <> w) then
    update public.game_matchmaking_queue set status = 'cancelled' where id = q.id;
    q := null;
  end if;
  if q.id is not null then update public.game_matchmaking_queue set seen_at = now() where id = q.id; end if;
  if q.id is null then
    perform public._game_check_active_rooms(me);
    insert into public.game_matchmaking_queue (user_id, game_id, skill, stake, wish) values (me, game, public._game_skill(me, game), entry, w) returning * into q;
  end if;
  perform public._game_try_match(q.id);
  select * into q from public.game_matchmaking_queue where id = q.id;
  return public._game_queue_json(q);
end;
$function$;

create or replace function public.game_queue_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := public._game_me();
  q  public.game_matchmaking_queue;
begin
  update public.game_matchmaking_queue set status = 'expired' where user_id = me and status = 'waiting' and seen_at < now() - interval '20 seconds';
  select * into q from public.game_matchmaking_queue where user_id = me order by queued_at desc limit 1;
  if not found then return null; end if;
  if q.status = 'waiting' then
    update public.game_matchmaking_queue set seen_at = now() where id = q.id;
    perform public._game_try_match(q.id);
    select * into q from public.game_matchmaking_queue where id = q.id;
  end if;
  return public._game_queue_json(q);
end;
$function$;

create or replace function public._crew_singles(gid text, with_ uuid[], most integer)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare res uuid[] := '{}'; x uuid;
begin
  for x in select q.user_id from public.game_matchmaking_queue q
            where q.game_id = gid and q.status = 'waiting' and q.stake = 0 and q.seen_at > now() - interval '20 seconds'
              and not exists (select 1 from public.game_crew_members m join public.game_crews c on c.id = m.crew_id and c.status = 'searching' where m.user_id = q.user_id)
              and not public.is_restricted(q.user_id, 'games')
            order by q.queued_at for update skip locked loop
    exit when cardinality(res) >= most;
    if not exists (select 1 from unnest(with_ || res) p where p = x or public.is_blocked_between(p, x)) then res := res || x; end if;
  end loop;
  return res;
end;
$function$;

create or replace function public._game_try_match(qid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q      public.game_matchmaking_queue;
  g      public.games;
  want   int;
  others uuid[];
  rid    uuid;
  host   uuid;
  r      public.game_rooms;
  seats  int;
  cf     public.game_hall_conf;
begin
  select * into q from public.game_matchmaking_queue where id = qid;
  if not found or q.status <> 'waiting' then return q.room_id; end if;
  perform pg_advisory_xact_lock(hashtext('game_match:' || q.game_id));
  select * into q from public.game_matchmaking_queue where id = qid;
  if q.status <> 'waiting' then return q.room_id; end if;
  if q.stake = 0 and q.queued_at > now() - interval '30 seconds' and exists (select 1 from public.game_crews c where c.game_id = q.game_id and c.status = 'searching') then
    perform public._crew_match(q.game_id);
    select * into q from public.game_matchmaking_queue where id = qid;
    if q.status <> 'waiting' then return q.room_id; end if;
    if exists (select 1 from public.game_crews c where c.game_id = q.game_id and c.status = 'searching') then return null; end if;
  end if;
  select * into g from public.games where id = q.game_id;
  -- A chip table is only for people who can pay its entry; some games need every chair (public.chip_games).
  seats := case when q.stake > 0 then (select c.seats from public.chip_games c where c.game_id = q.game_id) end;
  if q.stake > 0 and public._chips_refusal(q.user_id, q.game_id, q.stake) is not null then
    update public.game_matchmaking_queue set status = 'cancelled' where id = q.id;
    return null;
  end if;
  -- Games with a hall: whoever has gone is taken out of the open halls first.
  select * into cf from public.game_hall_conf x where x.game_id = q.game_id;
  if cf.game_id is not null then
    perform public._hall_tick(h.room_id) from public.game_halls h join public.game_rooms x on x.id = h.room_id where h.kind = 'quick' and x.game_id = q.game_id and x.status = 'waiting';
  end if;
  -- 1) An open quick-match room of this game with a free seat.
  for r in select * from public.game_rooms x
           where x.game_id = q.game_id and x.status = 'waiting' and x.visibility = 'public' and x.source = 'matchmaking' and x.stake = q.stake and x.settings @> q.wish
             -- at a chip table people of about the same strength meet; the longer the wait, the wider the search
             and (q.stake = 0 or abs(public._game_skill(x.host_id, x.game_id) - q.skill) <= public._game_tolerance(extract(epoch from now() - least(q.queued_at, x.created_at))))
             and (cf.game_id is not null or x.created_at > now() - interval '10 minutes') and (cf.game_id is null or exists (select 1 from public.game_halls h where h.room_id = x.id and h.kind = 'quick'))
             and not public.is_blocked_between(x.host_id, q.user_id)
             and not exists (select 1 from public.game_room_participants p where p.room_id = x.id and p.status = 'joined' and public.is_blocked_between(p.user_id, q.user_id))
             and (select count(*) from public.game_room_participants p where p.room_id = x.id and p.status = 'joined' and p.role = 'player') < x.max_players
             and not exists (select 1 from public.game_room_participants p where p.room_id = x.id and p.user_id = q.user_id and p.status = 'kicked')
           order by x.created_at limit 1 loop
    begin
      perform public._game_join(r.id, q.user_id, false, false);
      update public.game_room_participants set is_ready = true where room_id = r.id and user_id = q.user_id;
      update public.game_matchmaking_queue set status = 'matched', room_id = r.id, matched_at = now() where id = q.id;
      perform public._game_emit(r.id, 'lobby');
      return r.id;
    exception when sqlstate 'P0001' then
      null; -- could not join that one: try building a new room instead
    end;
  end loop;
  -- 2) Enough compatible people waiting: build a room for them.
  want := case when cf.game_id is null then least(g.max_players, 4) else g.max_players end;
  select coalesce(array_agg(x.user_id order by x.queued_at), '{}'::uuid[]) into others from (
    select w.user_id, w.queued_at from public.game_matchmaking_queue w
    where w.game_id = q.game_id and w.status = 'waiting' and w.seen_at > now() - interval '20 seconds' and w.id <> q.id and w.stake = q.stake and w.wish = q.wish
      and (q.stake = 0 or public._chips_refusal(w.user_id, w.game_id, w.stake) is null)
      and abs(w.skill - q.skill) <= public._game_tolerance(extract(epoch from now() - least(w.queued_at, q.queued_at)))
      and not public.is_blocked_between(w.user_id, q.user_id)
    order by w.queued_at limit want - 1) x;
  if cardinality(others) + 1 < greatest(2, g.min_players, coalesce(least(cf.open_at, g.max_players), 2)) then return null; end if;
  host := others[1];
  insert into public.game_rooms (game_id, host_id, name, visibility, code, min_players, max_players, settings, source, stake)
  values (g.id, host, 'Quick match', 'public', public._game_code(), coalesce(seats, greatest(2, g.min_players)), coalesce(seats, g.max_players),
          public._game_settings(g.id, q.wish), 'matchmaking', q.stake)
  returning id into rid;
  if cf.game_id is not null then insert into public.game_halls (room_id, kind, base) select x.id, 'quick', x.settings from public.game_rooms x where x.id = rid; end if;
  insert into public.game_room_participants (room_id, user_id, role, is_ready)
  select rid, u, 'player', true from unnest(others || q.user_id) u;
  update public.game_matchmaking_queue set status = 'matched', room_id = rid, matched_at = now()
   where status = 'waiting' and game_id = q.game_id and user_id = any (others || q.user_id);
  perform public._emit('inbox:' || u::text, 'game_matched', jsonb_build_object('room_id', rid)) from unnest(others || q.user_id) u;
  return rid;
end;
$function$;

-- ---------------------------------------------------------------- the room

create or replace function public.game_start(room uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me      uuid := public._game_me();
  r       public.game_rooms;
  players uuid[];
  s       public.game_sessions;
  res     jsonb;
  h       public.game_halls;
begin
  select * into r from public.game_rooms where id = room for update;
  if not found or r.host_id <> me then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select * into h from public.game_halls x where x.room_id = room;
  if h.kind = 'quick' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if r.status <> 'waiting' then raise exception 'already_started' using errcode = 'P0001'; end if;
  select coalesce(array_agg(p.user_id order by p.joined_at, p.user_id), '{}'::uuid[]) into players
    from public.game_room_participants p where p.room_id = room and p.status = 'joined' and p.role = 'player';
  if cardinality(players) < r.min_players then raise exception 'not_enough_players' using errcode = 'P0001'; end if;
  if exists (select 1 from public.game_room_participants p where p.room_id = room and p.status = 'joined' and p.role = 'player'
              and not p.is_ready and p.user_id <> me) then
    raise exception 'players_not_ready' using errcode = 'P0001';
  end if;
  -- Empty places in a game that can fill them with the computer: the room is asked first.
  if public._hall_ask(r, cardinality(players)) then
    if h.phase is distinct from 'vote' then
      delete from public.game_hall_votes v where v.room_id = room;
      insert into public.game_halls (room_id, kind, phase, base, until) values (room, 'own', 'vote', r.settings, now() + make_interval(secs => (select c.vote_s from public.game_hall_conf c where c.game_id = r.game_id)))
      on conflict (room_id) do update set phase = 'vote', base = excluded.base, until = excluded.until, round = 1;
      update public.game_rooms set last_activity_at = now() where id = room;
      perform public._game_emit(room, 'lobby');
    end if;
    return room;
  end if;
  insert into public.game_sessions (room_id, game_id, players, state, phase, version)
  values (room, r.game_id, players, jsonb_build_object('settings', r.settings), 'start', 0)
  returning * into s;
  res := public._game_dispatch(s, 'init', me, '{}'::jsonb);
  update public.game_rooms set status = 'in_progress', updated_at = now(), last_activity_at = now() where id = room;
  update public.game_invitations set status = 'expired' where room_id = room and status = 'pending';
  perform public._game_apply(s, res, me, null);
  return s.id;
end;
$function$;

create or replace function public.game_rematch(room uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := public._game_me();
  h  public.game_halls;
begin
  select * into h from public.game_halls x where x.room_id = room;
  -- A quick match has no owner: whoever is still here may open the hall again, and everybody says for themselves that they play on.
  if h.kind = 'quick' then
    if not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined' and p.role = 'player') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    perform 1 from public.game_rooms r where r.id = room for update;
    update public.game_rooms r set status = 'waiting', settings = h.base, updated_at = now(), last_activity_at = now() where r.id = room and r.status = 'completed';
    if found then
      update public.game_halls x set phase = 'alone', until = null, round = 1, opened_at = now() where x.room_id = room;
      update public.game_room_participants p set is_ready = (p.user_id = me) where p.room_id = room and p.status = 'joined';
    elsif exists (select 1 from public.game_rooms r where r.id = room and r.status = 'waiting') then
      update public.game_room_participants p set is_ready = true where p.room_id = room and p.user_id = me and p.status = 'joined';
    else raise exception 'not_allowed' using errcode = 'P0001';
    end if;
    perform public._game_emit(room, 'lobby');
    return;
  end if;
  update public.game_rooms set status = 'waiting', settings = coalesce(h.base, settings), updated_at = now(), last_activity_at = now()
   where id = room and host_id = me and status = 'completed';
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.game_room_participants set is_ready = (user_id = me) where room_id = room and status = 'joined';
  delete from public.game_halls x where x.room_id = room;
  perform public._game_emit(room, 'lobby');
end;
$function$;

create or replace function public.game_kick(room uuid, target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := public._game_me();
begin
  if exists (select 1 from public.game_halls h where h.room_id = room and h.kind = 'quick') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.game_rooms r where r.id = room and r.host_id = me and r.status = 'waiting') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if target = me then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.game_room_participants set status = 'kicked', left_at = now(), is_ready = false
   where room_id = room and user_id = target and status = 'joined';
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._game_emit(room, 'lobby');
end;
$function$;

create or replace function public.game_transfer_host(room uuid, target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := public._game_me();
  r  public.game_rooms;
begin
  perform public._check_rate('game_host');
  if exists (select 1 from public.game_halls h where h.room_id = room and h.kind = 'quick') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  if target is null or target = me then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  -- Lock order as in game_leave_room: participant row, then room.
  perform 1 from public.game_room_participants p where p.room_id = room and p.user_id = target and p.status = 'joined' and p.role = 'player' for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into r from public.game_rooms where id = room for update;
  if not found or r.host_id <> me or r.status not in ('waiting', 'completed') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.game_rooms set host_id = target, updated_at = now(), last_activity_at = now() where id = room;
  update public.game_room_participants set is_ready = true where room_id = room and user_id in (me, target) and status = 'joined';
  perform public._game_emit(room, 'lobby');
end;
$function$;

create or replace function public.game_update_room(room uuid, room_name text DEFAULT NULL::text, room_visibility text DEFAULT NULL::text, max_people integer DEFAULT NULL::integer, room_settings jsonb DEFAULT NULL::jsonb, spectators boolean DEFAULT NULL::boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := public._game_me();
  r  public.game_rooms;
  g  public.games;
  players int;
begin
  if exists (select 1 from public.game_halls h where h.room_id = room and h.kind = 'quick') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select * into r from public.game_rooms where id = room for update;
  if not found or r.host_id <> me or r.status <> 'waiting' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  select * into g from public.games where id = r.game_id;
  if room_name is not null and char_length(btrim(room_name)) not between 1 and 60 then raise exception 'invalid_name' using errcode = 'P0001'; end if;
  if room_visibility is not null and room_visibility not in ('public', 'friends', 'private') then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  select count(*) into players from public.game_room_participants x where x.room_id = room and x.status = 'joined' and x.role = 'player';
  if max_people is not null and (max_people not between greatest(g.min_players, r.min_players, players) and g.max_players) then
    raise exception 'invalid_player_count' using errcode = 'P0001';
  end if;
  update public.game_rooms set
    name = coalesce(btrim(room_name), name),
    visibility = coalesce(room_visibility, visibility),
    max_players = coalesce(max_people, max_players),
    settings = case when room_settings is null then settings else public._game_settings(game_id, room_settings) end,
    allow_spectators = coalesce(spectators and g.supports_spectators, allow_spectators),
    updated_at = now(), last_activity_at = now()
  where id = room;
  delete from public.game_halls h where h.room_id = room;  -- other rules, another question
  -- New settings: everybody confirms again.
  if room_settings is not null then
    update public.game_room_participants set is_ready = (user_id = me) where room_id = room and status = 'joined';
  end if;
  perform public._game_emit(room, 'lobby');
end;
$function$;

create or replace function public.game_set_ready(room uuid, ready boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := public._game_me();
begin
  if not coalesce(ready, false) and exists (select 1 from public.game_halls h where h.room_id = room and h.kind = 'quick') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  update public.game_room_participants p set is_ready = coalesce(ready, false), last_seen_at = now()
   where p.room_id = room and p.user_id = me and p.status = 'joined' and p.role = 'player'
     and exists (select 1 from public.game_rooms r where r.id = room and r.status = 'waiting');
  if not found then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  perform public._game_emit(room, 'lobby');
end;
$function$;

create or replace function public.game_list_rooms(game text DEFAULT NULL::text, lim integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := public._game_me();
begin
  update public.game_rooms set status = 'expired', updated_at = now()
   where status = 'waiting' and last_activity_at < now() - interval '2 hours';
  -- halls nobody looks at any more
  update public.game_rooms r set status = 'cancelled', updated_at = now()
   where r.status = 'waiting' and exists (select 1 from public.game_halls h where h.room_id = r.id and h.kind = 'quick')
     and not exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.last_seen_at > now() - interval '30 seconds');
  return (select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) from (
    select public._game_room_json(r, me) as j, r.created_at
    from public.game_rooms r
    where r.status = 'waiting' and (game is null or r.game_id = game)
      and r.visibility in ('public', 'friends')
      and public._game_can_view(r.id, me)
      and not exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = me and p.status = 'kicked')
      and (select count(*) from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player') < r.max_players
    order by r.created_at desc
    limit greatest(1, least(coalesce(lim, 30), 50))) x);
end;
$function$;

create or replace function public._game_lobby_of(r game_rooms)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('auto_start_at', r.auto_start_at) || public._hall_json(r)
      || case when r.game_id = 'racing' then jsonb_build_object('cars', (
           select coalesce(jsonb_object_agg(c.user_id::text, jsonb_build_object('vehicle_id', c.vehicle_id, 'paint', c.paint)), '{}'::jsonb)
           from public.racing_lobby_cars c
           join public.game_room_participants p on p.room_id = c.room_id and p.user_id = c.user_id and p.status = 'joined' and p.role = 'player'
           where c.room_id = r.id))
         else '{}'::jsonb end;
$function$;

create or replace function public.game_state(room uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me  uuid := public._game_me();
  r   public.game_rooms;
  s   public.game_sessions;
  mine public.game_room_participants;
  nh  uuid;
  last_s public.game_sessions;
  v   jsonb;
begin
  if not public._game_can_view(room, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into mine from public.game_room_participants where room_id = room and user_id = me;
  if found and mine.status = 'joined' and (mine.last_seen_at < now() - interval '10 seconds' or mine.last_seen_at <= mine.joined_at
       or (mine.last_seen_at < now() - interval '4 seconds' and exists (select 1 from public.game_halls h join public.game_rooms x on x.id = h.room_id where h.room_id = room and x.status = 'waiting'))) then
    update public.game_room_participants set last_seen_at = now() where room_id = room and user_id = me;
  end if;
  select * into s from public.game_sessions where room_id = room and status = 'in_progress';
  if found and s.deadline is not null and s.deadline <= now() then
    perform public._game_advance(s.id);
  end if;
  perform public._hall_tick(room);
  select * into r from public.game_rooms where id = room;
  -- Quick match of a race game: its lobby timer ran out -> the race starts with whoever is there (at least 2 drivers).
  if r.status = 'waiting' and r.auto_start_at is not null and r.auto_start_at <= now() then
    perform public._game_autostart(room);
    select * into r from public.game_rooms where id = room;
    if r.status = 'waiting' and r.auto_start_at is not null then
      -- Too few drivers left: an ordinary lobby from now on (the host starts, or the last seat does).
      update public.game_rooms set auto_start_at = null where id = room returning * into r;
    end if;
  end if;
  -- Host hand-over also on the results screen (a gone host would otherwise lock "play again").
  if r.status in ('waiting', 'completed') then
    if r.status = 'waiting' and r.last_activity_at < now() - interval '2 hours' then
      update public.game_rooms set status = 'expired', updated_at = now() where id = room returning * into r;
    elsif not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = r.host_id
                       and p.status = 'joined' and p.last_seen_at > now() - interval '90 seconds') then
      nh := public._game_pick_host(room, r.host_id);
      if nh is not null and nh <> r.host_id then
        update public.game_rooms set host_id = nh, updated_at = now() where id = room returning * into r;
        update public.game_room_participants set is_ready = true where room_id = room and user_id = nh;
        perform public._game_emit(room, 'lobby');
      end if;
    end if;
  end if;
  select * into last_s from public.game_sessions where room_id = room order by started_at desc limit 1;
  if last_s.id is not null and last_s.status <> 'cancelled' then v := public._game_view_of(last_s, me); end if;
  select * into mine from public.game_room_participants where room_id = room and user_id = me;
  return jsonb_build_object(
    'server_now', now(),
    'room', public._game_room_json(r, me),
    'lobby', public._game_lobby_of(r),
    'me', case when mine.user_id is not null then jsonb_build_object('role', mine.role, 'status', mine.status, 'is_ready', mine.is_ready) end,
    'participants', (select coalesce(jsonb_agg(jsonb_build_object(
                        'user', public._game_profile(p.user_id), 'user_id', p.user_id, 'role', p.role, 'is_ready', p.is_ready,
                        'status', p.status, 'online', p.last_seen_at > now() - interval '45 seconds', 'joined_at', p.joined_at)
                        order by p.joined_at, p.user_id), '[]'::jsonb)
                     from public.game_room_participants p where p.room_id = room and p.status = 'joined'),
    'session', case when last_s.id is null then null else jsonb_build_object(
                  'id', last_s.id, 'status', last_s.status, 'phase', last_s.phase, 'round', last_s.round, 'version', last_s.version,
                  'deadline', last_s.deadline, 'started_at', last_s.started_at, 'completed_at', last_s.completed_at,
                  'players', (select coalesce(jsonb_agg(public._game_profile(u.p) order by u.n), '[]'::jsonb) from unnest(last_s.players) with ordinality u(p, n)),
                  'active', to_jsonb(public._game_active(last_s.id)),
                  'scores', coalesce(v->'scores', last_s.state->'scores'),
                  'view', v) end,
    'results', (select coalesce(jsonb_agg(jsonb_build_object('user_id', x.user_id, 'score', x.score, 'rank', x.rank, 'outcome', x.outcome,
                   'duration_seconds', x.duration_seconds, 'left', coalesce((x.metadata->>'left')::boolean, false)) order by x.rank, x.user_id), '[]'::jsonb)
                from public.game_results x where x.session_id = last_s.id)
  );
end;
$function$;

-- ---------------------------------------------------------------- who may call what
revoke all on function public._hall_figures(text, jsonb, boolean, int), public._hall_plain(text, jsonb, int), public._hall_ask(public.game_rooms, int), public._hall_count(uuid),
  public._hall_options(public.game_rooms, public.game_halls, int), public._hall_people(uuid), public._hall_in(), public._hall_changed(), public._hall_start(uuid, boolean),
  public._hall_tick(uuid), public._hall_json(public.game_rooms) from public, anon, authenticated;
revoke all on function public.game_hall_vote(uuid, text) from public, anon;
grant execute on function public.game_hall_vote(uuid, text) to authenticated;
