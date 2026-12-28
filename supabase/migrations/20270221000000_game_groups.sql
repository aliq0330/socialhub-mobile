-- Groups before a game (docs/GAME-GROUPS.md): up to four people gather, the leader picks a game, and in a team game they enter as ONE side against a
-- rival side. Called "crew" in names, because a "group" is already a kind of chat.
--
--  * Team games (manifest key `crew`): the group searches. First other groups, after 20 seconds also people who pressed quick match alone, after 45
--    seconds the leader is asked whether to play against the computer (if the group allows it and the game has computer players on the server).
--  * `fill_seats`: a missing place of the own side is filled (a person of the quick match queue, else the computer). Off = the place stays closed:
--    three play against four and nobody else can enter, no computer either.
--  * Other games: the group plays among itself in a private room that everybody is put into.
--  * The sides of a match are data of its room (`game_rooms.sides`, `game_room_participants.team`); when a match starts they become `settings.plan`,
--    one digit for each seat, which every team game reads (src/features/games/kit/crew.ts).
--
-- Clients read no table here: everything goes through the functions below. Safe to run twice.
-- Rollback: supabase/rollback/20270221000000_game_groups.down.sql.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.game_crews (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  leader_id   uuid not null references auth.users(id) on delete cascade,
  game_id     text references public.games(id) on delete set null,
  fill_seats  boolean not null default true,
  allow_bots  boolean not null default true,
  status      text not null default 'open' check (status in ('open', 'searching')),
  search_at   timestamptz,
  ask_at      timestamptz,
  room_id     uuid references public.game_rooms(id) on delete set null,
  matched_at  timestamptz,
  created_at  timestamptz not null default now(),
  check ((status = 'searching') = (search_at is not null))
);
create index if not exists game_crews_searching_idx on public.game_crews (game_id, search_at) where status = 'searching';
create index if not exists game_crews_leader_idx on public.game_crews (leader_id);
create index if not exists game_crews_game_idx on public.game_crews (game_id);
create index if not exists game_crews_room_idx on public.game_crews (room_id);

-- One group per person: the key is the person.
create table if not exists public.game_crew_members (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  crew_id      uuid not null references public.game_crews(id) on delete cascade,
  is_ready     boolean not null default false,
  wish         text references public.games(id) on delete set null,
  joined_at    timestamptz not null default clock_timestamp(),
  last_seen_at timestamptz not null default now()
);
create index if not exists game_crew_members_crew_idx on public.game_crew_members (crew_id);
create index if not exists game_crew_members_wish_idx on public.game_crew_members (wish);

create table if not exists public.game_crew_invites (
  id          uuid primary key default gen_random_uuid(),
  crew_id     uuid not null references public.game_crews(id) on delete cascade,
  sender_id   uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid not null references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '30 minutes',
  unique (crew_id, receiver_id)
);
create index if not exists game_crew_invites_receiver_idx on public.game_crew_invites (receiver_id);
create index if not exists game_crew_invites_sender_idx on public.game_crew_invites (sender_id);

alter table public.game_crews enable row level security;
alter table public.game_crew_members enable row level security;
alter table public.game_crew_invites enable row level security;
revoke all on public.game_crews, public.game_crew_members, public.game_crew_invites from anon, authenticated;

-- Seats of the two sides in a match between groups (null = an ordinary room), and which side somebody plays for.
alter table public.game_rooms add column if not exists sides smallint[] check (sides is null or (cardinality(sides) = 2 and sides[1] between 1 and 4 and sides[2] between 1 and 4));
alter table public.game_room_participants add column if not exists team smallint check (team in (0, 1));

update public.games set manifest = manifest || '{"crew": {"side": 4, "bots": true}}'::jsonb where id in ('copsrobbers', 'giantball', 'dodgeball', 'hideseek');
update public.games set manifest = manifest || '{"crew": {"side": 4, "bots": false}}'::jsonb where id = 'forbidden';

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('game_crew', 30, 3600, 'game groups made or joined per user per hour'),
  ('game_crew_act', 60, 60, 'choices in a game group per user per minute')
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- The sides of a match: written into the settings at the moment it starts, from the people who are in the room then
-- ---------------------------------------------------------------------------
create or replace function public._game_sides_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r    public.game_rooms;
  n    int[] := array[0, 0];
  teams int[] := '{}';
  t    int;
  u    uuid;
  plan text;
begin
  select * into r from public.game_rooms where id = new.room_id;
  if r.sides is null then return new; end if;
  foreach u in array new.players loop
    select p.team into t from public.game_room_participants p where p.room_id = r.id and p.user_id = u;
    if t is not null then n[t + 1] := n[t + 1] + 1; end if;
    teams := teams || t;
  end loop;
  -- somebody who came later (play again) goes where more places are free
  for i in 1..cardinality(teams) loop
    if teams[i] is null then
      teams[i] := case when r.sides[1] - n[1] >= r.sides[2] - n[2] then 0 else 1 end;
      n[teams[i] + 1] := n[teams[i] + 1] + 1;
    end if;
  end loop;
  plan := array_to_string(teams, '');
  if coalesce((select (g.manifest->'crew'->>'bots')::boolean from public.games g where g.id = r.game_id), false) then
    plan := plan || repeat('0', greatest(0, r.sides[1] - n[1])) || repeat('1', greatest(0, r.sides[2] - n[2]));
  end if;
  new.state := jsonb_set(new.state, '{settings}', coalesce(new.state->'settings', '{}'::jsonb) || jsonb_build_object('plan', plan));
  update public.game_rooms set settings = settings || jsonb_build_object('plan', plan) where id = r.id;
  return new;
end;
$$;
drop trigger if exists game_sessions_a_sides on public.game_sessions;
create trigger game_sessions_a_sides before insert on public.game_sessions for each row execute function public._game_sides_plan();

-- ---------------------------------------------------------------------------
-- Inside
-- ---------------------------------------------------------------------------
create or replace function public._crew_people(cid uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.user_id order by m.joined_at, m.user_id), '{}'::uuid[]) from public.game_crew_members m where m.crew_id = cid;
$$;

/* My group, locked. Lock order everywhere: quick match lock of the game -> group -> members. */
create or replace function public._crew_mine(me uuid) returns public.game_crews
language plpgsql security definer set search_path = '' as $$
declare c public.game_crews;
begin
  select x.* into c from public.game_crews x join public.game_crew_members m on m.crew_id = x.id where m.user_id = me for update of x;
  if c.id is null then raise exception 'crew_none' using errcode = 'P0001'; end if;
  return c;
end;
$$;

create or replace function public._crew_stop(cid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.game_crews set status = 'open', search_at = null, ask_at = null where id = cid and status = 'searching';
$$;

/* Somebody goes: the next one leads, the last one closes the group. A search ends, it was for other people. */
create or replace function public._crew_out(cid uuid, who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.game_crews; next_one uuid;
begin
  select * into c from public.game_crews where id = cid for update;
  if not found then return; end if;
  delete from public.game_crew_members where crew_id = cid and user_id = who;
  select m.user_id into next_one from public.game_crew_members m where m.crew_id = cid order by (m.last_seen_at > now() - interval '1 minute') desc, m.joined_at limit 1;
  if next_one is null then delete from public.game_crews where id = cid; return; end if;
  perform public._crew_stop(cid);
  if c.leader_id = who then update public.game_crews set leader_id = next_one where id = cid; end if;
end;
$$;

create or replace function public._crew_in(cid uuid, me uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.game_crews; old uuid; people uuid[];
begin
  perform public._assert_not_restricted('games');
  select crew_id into old from public.game_crew_members where user_id = me;
  if old = cid then return; end if;
  -- out of the old one first; two groups are never locked in a different order than their ids
  if old is not null then
    perform 1 from public.game_crews x where x.id in (old, cid) order by x.id for update;
    perform public._crew_out(old, me);
  end if;
  select * into c from public.game_crews where id = cid for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  people := public._crew_people(cid);
  if exists (select 1 from unnest(people) p where public.is_blocked_between(p, me)) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if cardinality(people) >= 4 then raise exception 'crew_full' using errcode = 'P0001'; end if;
  if c.status = 'searching' then raise exception 'crew_busy' using errcode = 'P0001'; end if;
  insert into public.game_crew_members (user_id, crew_id) values (me, cid);
  delete from public.game_crew_invites where crew_id = cid and receiver_id = me;
end;
$$;

create or replace function public._crew_json(c public.game_crews, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'code', c.code, 'leader_id', c.leader_id, 'game_id', c.game_id, 'fill_seats', c.fill_seats, 'allow_bots', c.allow_bots,
    'status', c.status, 'search_at', c.search_at,
    'ask', c.status = 'searching' and c.allow_bots and c.ask_at <= now()
      and coalesce((select (g.manifest->'crew'->>'bots')::boolean from public.games g where g.id = c.game_id), false),
    -- the match the group was put into, as long as the viewer has a seat in it
    'room', (select jsonb_build_object('id', r.id, 'game_id', r.game_id, 'status', r.status, 'at', c.matched_at)
             from public.game_rooms r join public.game_room_participants p on p.room_id = r.id and p.user_id = viewer and p.status = 'joined'
             where r.id = c.room_id and r.status in ('waiting', 'in_progress')),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('user', public._game_profile(m.user_id), 'user_id', m.user_id, 'ready', m.is_ready, 'wish', m.wish,
                  'here', m.last_seen_at > now() - interval '30 seconds') order by m.joined_at, m.user_id), '[]'::jsonb)
                from public.game_crew_members m where m.crew_id = c.id));
$$;

/* Opens the room of a match between two sides and starts it at once: everybody has said that they are ready. */
create or replace function public._crew_play(gid text, host uuid, one uuid[], two uuid[], seats int[], crews uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  g    public.games;
  r    public.game_rooms;
  s    public.game_sessions;
  all_ uuid[] := one || two;
  nid  uuid;
  who  text;
begin
  select * into g from public.games where id = gid;
  select coalesce(nullif(btrim(p.display_name), ''), p.username, 'Catpa') into who from public.profiles p where p.id = host;
  insert into public.game_rooms (game_id, host_id, name, visibility, code, min_players, max_players, settings, source, sides)
  values (gid, host, left(who, 60), 'private', public._game_code(), least(g.min_players, seats[1] + seats[2]), greatest(seats[1] + seats[2], g.min_players), public._game_settings(gid, '{}'::jsonb), 'matchmaking', seats)
  returning * into r;
  insert into public.game_room_participants (room_id, user_id, role, is_ready, team)
  select r.id, u, 'player', true, case when u = any (one) then 0 else 1 end from unnest(all_) u;
  -- people who waited alone have found their match; whoever is in a group waits for nothing else any more
  update public.game_matchmaking_queue q
     set status = case when q.game_id = gid and q.stake = 0 then 'matched' else 'cancelled' end, room_id = case when q.game_id = gid and q.stake = 0 then r.id end, matched_at = now()
   where q.status = 'waiting' and q.user_id = any (all_);
  update public.game_crews set status = 'open', search_at = null, ask_at = null, room_id = r.id, matched_at = now() where id = any (crews);
  update public.game_crew_members set is_ready = false, wish = null where crew_id = any (crews);
  insert into public.game_sessions (room_id, game_id, players, state, phase, version)
  values (r.id, gid, all_, jsonb_build_object('settings', r.settings), 'start', 0) returning * into s;
  update public.game_rooms set status = 'in_progress', updated_at = now(), last_activity_at = now() where id = r.id;
  perform public._game_apply(s, public._game_dispatch(s, 'init', host, '{}'::jsonb), host, null);
  perform public._crew_tell(crews, r.id, gid);
  perform public._emit('inbox:' || u::text, 'game_matched', jsonb_build_object('room_id', r.id)) from unnest(all_) u;
  return r.id;
end;
$$;

/* Members who are not looking at the group right now hear of the match through their notifications. */
create or replace function public._crew_tell(crews uuid[], rid uuid, gid text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notification_events (user_id, type, params, dedupe_key)
  select m.user_id, 'crew_match', jsonb_build_object('room_id', rid, 'game_id', gid), 'crew_match:' || rid::text
  from public.game_crew_members m where m.crew_id = any (crews) and m.last_seen_at < now() - interval '10 seconds'
  on conflict (user_id, dedupe_key) do nothing;
$$;

/* People who wait alone for this game, nobody blocked by or blocking anybody of `with_`. */
create or replace function public._crew_singles(gid text, with_ uuid[], most int) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare res uuid[] := '{}'; x uuid;
begin
  for x in select q.user_id from public.game_matchmaking_queue q
            where q.game_id = gid and q.status = 'waiting' and q.stake = 0 and q.queued_at > now() - interval '5 minutes'
              and not exists (select 1 from public.game_crew_members m join public.game_crews c on c.id = m.crew_id and c.status = 'searching' where m.user_id = q.user_id)
              and not public.is_restricted(q.user_id, 'games')
            order by q.queued_at for update skip locked loop
    exit when cardinality(res) >= most;
    if not exists (select 1 from unnest(with_ || res) p where p = x or public.is_blocked_between(p, x)) then res := res || x; end if;
  end loop;
  return res;
end;
$$;

/* Looks once at everybody who searches this game. `against`: this group has said yes to the computer. */
create or replace function public._crew_match(gid text, against uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  most  int;
  bots  boolean;
  a     public.game_crews;
  b     public.game_crews;
  pa    uuid[];
  pb    uuid[];
  alone uuid[];
  miss  int[];
  mine  int;
  ok    boolean;
begin
  perform pg_advisory_xact_lock(hashtext('game_match:' || gid));
  select (g.manifest->'crew'->>'side')::int, coalesce((g.manifest->'crew'->>'bots')::boolean, false) into most, bots from public.games g where g.id = gid and g.is_active;
  if most is null then return; end if;
  -- nobody looks at it any more, or it has searched long enough
  update public.game_crews c set status = 'open', search_at = null, ask_at = null
   where c.game_id = gid and c.status = 'searching'
     and (c.search_at < now() - interval '15 minutes' or not exists (select 1 from public.game_crew_members m where m.crew_id = c.id and m.last_seen_at > now() - interval '40 seconds'));

  for a in select * from public.game_crews c where c.game_id = gid and c.status = 'searching' order by (c.id = against) desc nulls last, c.search_at for update loop
    continue when not exists (select 1 from public.game_crews c where c.id = a.id and c.status = 'searching'); -- found its rival a moment ago
    pa := public._crew_people(a.id);

    -- 1) another group: the one with the same number of people first
    select c.* into b from public.game_crews c
     where c.game_id = gid and c.status = 'searching' and c.id <> a.id
       and not exists (select 1 from unnest(pa) x cross join unnest(public._crew_people(c.id)) y where public.is_blocked_between(x, y))
     order by abs(cardinality(public._crew_people(c.id)) - cardinality(pa)), c.search_at limit 1 for update;
    if found then
      pb := public._crew_people(b.id);
      miss := array[case when a.fill_seats then most - cardinality(pa) else 0 end, case when b.fill_seats then most - cardinality(pb) else 0 end];
      alone := public._crew_singles(gid, pa || pb, miss[1] + miss[2]);
      -- a missing place waits a little for a person; then the computer takes it, or it stays empty where there are no computers
      if cardinality(alone) < miss[1] + miss[2] and least(a.search_at, b.search_at) > now() - interval '15 seconds' and against is null then continue; end if;
      -- one here, one there, so that nobody gets all the strangers
      for i in 1..cardinality(alone) loop
        if miss[1] - (cardinality(pa) - cardinality(public._crew_people(a.id))) >= miss[2] - (cardinality(pb) - cardinality(public._crew_people(b.id))) then pa := pa || alone[i]; else pb := pb || alone[i]; end if;
      end loop;
      perform public._crew_play(gid, a.leader_id, pa, pb,
        array[case when a.fill_seats and bots then most else cardinality(pa) end, case when b.fill_seats and bots then most else cardinality(pb) end], array[a.id, b.id]);
      continue;
    end if;

    -- 2) a rival side of people who came alone, or the computer after a yes
    ok := bots and a.allow_bots and against = a.id;
    if a.search_at > now() - interval '20 seconds' and not coalesce(ok, false) then continue; end if;
    mine := case when a.fill_seats then most - cardinality(pa) else 0 end;
    alone := public._crew_singles(gid, pa, most + mine);
    if coalesce(ok, false) or cardinality(alone) >= most or (cardinality(alone) >= 2 and (not bots or a.allow_bots)) then
      pb := alone[1:most];
      pa := pa || alone[most + 1:];
      perform public._crew_play(gid, a.leader_id, pa, coalesce(pb, '{}'::uuid[]),
        array[case when a.fill_seats and bots then most else cardinality(pa) end, case when bots then most else cardinality(pb) end], array[a.id]);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- What the app calls. Every one answers with the group as it is afterwards.
-- ---------------------------------------------------------------------------
create or replace function public.game_crew_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); c public.game_crews; nl uuid;
begin
  select x.* into c from public.game_crews x join public.game_crew_members m on m.crew_id = x.id where m.user_id = me;
  if c.id is not null then
    if c.status = 'searching' then
      -- seen first, so that a search does not end because this very call is late
      perform pg_advisory_xact_lock(hashtext('game_match:' || c.game_id));
      update public.game_crew_members set last_seen_at = now() where user_id = me and last_seen_at < now() - interval '3 seconds';
      perform public._crew_match(c.game_id);
    elsif c.leader_id <> me then
      -- a leader who has gone hands over to somebody who is here
      if not exists (select 1 from public.game_crew_members m where m.user_id = c.leader_id and m.last_seen_at > now() - interval '3 minutes') then
        select x.id into nl from public.game_crews x where x.id = c.id for update skip locked;
        if nl is not null then update public.game_crews set leader_id = me where id = c.id and leader_id = c.leader_id; end if;
      end if;
    end if;
    update public.game_crew_members set last_seen_at = now() where user_id = me and last_seen_at < now() - interval '3 seconds';
    select x.* into c from public.game_crews x join public.game_crew_members m on m.crew_id = x.id where m.user_id = me;
  end if;
  return jsonb_build_object(
    'server_now', now(),
    'crew', case when c.id is not null then public._crew_json(c, me) end,
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'sender', public._game_profile(i.sender_id), 'game_id', x.game_id,
                  'people', cardinality(public._crew_people(x.id)), 'expires_at', i.expires_at) order by i.created_at desc), '[]'::jsonb)
                from public.game_crew_invites i join public.game_crews x on x.id = i.crew_id
                where i.receiver_id = me and i.expires_at > now() and x.id is distinct from c.id and not public.is_blocked_between(i.sender_id, me)));
end;
$$;

create or replace function public.game_crew_create() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); cid uuid; c text;
begin
  perform public._check_rate('game_crew');
  if exists (select 1 from public.game_crew_members where user_id = me) then return public.game_crew_state(); end if;
  perform public._assert_not_restricted('games');
  delete from public.game_crew_invites where expires_at < now();
  -- groups everybody walked away from
  delete from public.game_crews x where x.id in (
    select y.id from public.game_crews y where y.created_at < now() - interval '3 hours'
       and not exists (select 1 from public.game_crew_members m where m.crew_id = y.id and m.last_seen_at > now() - interval '3 hours') for update skip locked);
  loop
    c := public._game_code();
    exit when not exists (select 1 from public.game_crews x where x.code = c);
  end loop;
  insert into public.game_crews (code, leader_id) values (c, me) returning id into cid;
  insert into public.game_crew_members (user_id, crew_id) values (me, cid);
  return public.game_crew_state();
end;
$$;

create or replace function public.game_crew_invite(target uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); c public.game_crews; iid uuid;
begin
  perform public._check_rate('game_invite');
  c := public._crew_mine(me);
  if target is null or target = me or not public.are_friends(me, target) or public.is_blocked_between(me, target) then raise exception 'not_friends' using errcode = 'P0001'; end if;
  if exists (select 1 from public.game_crew_members where crew_id = c.id and user_id = target) then raise exception 'crew_member' using errcode = 'P0001'; end if;
  if cardinality(public._crew_people(c.id)) >= 4 then raise exception 'crew_full' using errcode = 'P0001'; end if;
  insert into public.game_crew_invites (crew_id, sender_id, receiver_id) values (c.id, me, target)
  on conflict (crew_id, receiver_id) do update set sender_id = excluded.sender_id, created_at = now(), expires_at = now() + interval '30 minutes'
  returning id into iid;
  insert into public.notification_events (user_id, type, params, dedupe_key)
  values (target, 'crew_invite', jsonb_build_object('sender_name', (select coalesce(p.display_name, p.username) from public.profiles p where p.id = me), 'invite_id', iid),
          'crew_invite:' || iid::text || ':' || to_char(now(), 'YYYYMMDDHH24MI'))
  on conflict (user_id, dedupe_key) do nothing;
  return iid;
end;
$$;

create or replace function public.game_crew_respond(invite uuid, accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); i public.game_crew_invites;
begin
  select * into i from public.game_crew_invites where id = invite and receiver_id = me;
  if not found or i.expires_at <= now() then raise exception 'invitation_expired' using errcode = 'P0001'; end if;
  if coalesce(accept, false) then
    perform public._check_rate('game_crew');
    perform public._crew_in(i.crew_id, me);
  else
    delete from public.game_crew_invites where id = i.id;
  end if;
  return public.game_crew_state();
end;
$$;

create or replace function public.game_crew_join(crew_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); cid uuid;
begin
  perform public._check_rate('game_join');
  select id into cid from public.game_crews where code = upper(btrim(coalesce(crew_code, '')));
  if cid is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._crew_in(cid, me);
  return public.game_crew_state();
end;
$$;

create or replace function public.game_crew_leave() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); c public.game_crews;
begin
  c := public._crew_mine(me);
  perform public._crew_out(c.id, me);
  return public.game_crew_state();
end;
$$;

/* The leader takes somebody out, or (null) closes the group. */
create or replace function public.game_crew_remove(target uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); c public.game_crews;
begin
  c := public._crew_mine(me);
  if c.leader_id <> me or target = me then raise exception 'crew_leader' using errcode = 'P0001'; end if;
  if target is null then delete from public.game_crews where id = c.id; else perform public._crew_out(c.id, target); end if;
  return public.game_crew_state();
end;
$$;

/* The leader's choices; null = as it is. Another game: everybody says again that they are ready. */
create or replace function public.game_crew_set(game text default null, fill boolean default null, bots boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); c public.game_crews;
begin
  perform public._check_rate('game_crew_act');
  c := public._crew_mine(me);
  if c.leader_id <> me then raise exception 'crew_leader' using errcode = 'P0001'; end if;
  if game is not null and not exists (select 1 from public.games g where g.id = game and g.is_active and g.max_players > 1) then raise exception 'unknown_game' using errcode = 'P0001'; end if;
  perform public._crew_stop(c.id);
  update public.game_crews set game_id = coalesce(game, game_id), fill_seats = coalesce(fill, fill_seats), allow_bots = coalesce(bots, allow_bots) where id = c.id;
  if game is not null and game is distinct from c.game_id then update public.game_crew_members set is_ready = false where crew_id = c.id; end if;
  return public.game_crew_state();
end;
$$;

/* What I say: ready or not, and the game I would like (an empty text = none). */
create or replace function public.game_crew_say(ready boolean default null, wish text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); c public.game_crews;
begin
  perform public._check_rate('game_crew_act');
  c := public._crew_mine(me);
  if coalesce(wish, '') <> '' and not exists (select 1 from public.games g where g.id = game_crew_say.wish and g.is_active and g.max_players > 1) then raise exception 'unknown_game' using errcode = 'P0001'; end if;
  if ready then perform public._assert_not_restricted('games'); perform public._game_check_active_rooms(me); end if;
  if ready = false then perform public._crew_stop(c.id); end if;
  update public.game_crew_members m set is_ready = coalesce(game_crew_say.ready, m.is_ready), wish = case when game_crew_say.wish is null then m.wish else nullif(game_crew_say.wish, '') end, last_seen_at = now() where m.user_id = me;
  return public.game_crew_state();
end;
$$;

/* The leader starts: a team game begins to search, any other game opens a private room with everybody in it. */
create or replace function public.game_crew_go() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me     uuid := public._game_me();
  c      public.game_crews;
  g      public.games;
  people uuid[];
  n      int;
  most   int;
  rid    uuid;
  who    text;
begin
  perform public._check_rate('game_crew_act');
  select x.game_id into c.game_id from public.game_crews x join public.game_crew_members m on m.crew_id = x.id where m.user_id = me;
  if c.game_id is not null then perform pg_advisory_xact_lock(hashtext('game_match:' || c.game_id)); end if;
  c := public._crew_mine(me);
  if c.leader_id <> me then raise exception 'crew_leader' using errcode = 'P0001'; end if;
  if c.status = 'searching' then return public.game_crew_state(); end if;
  select * into g from public.games where id = c.game_id and is_active;
  if not found then raise exception 'crew_no_game' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('games');
  perform public._game_check_active_rooms(me);
  people := public._crew_people(c.id);
  n := cardinality(people);
  most := (g.manifest->'crew'->>'side')::int;
  if n < greatest(2, case when most is null then g.min_players else 2 end) then raise exception 'crew_small' using errcode = 'P0001'; end if;
  if n > coalesce(most, g.max_players) then raise exception 'crew_big' using errcode = 'P0001'; end if;
  if exists (select 1 from public.game_crew_members m where m.crew_id = c.id and m.user_id <> me
              and (not m.is_ready or m.last_seen_at < now() - interval '3 minutes' or public.is_restricted(m.user_id, 'games'))) then
    raise exception 'players_not_ready' using errcode = 'P0001';
  end if;
  update public.game_crew_members set last_seen_at = now(), is_ready = true where user_id = me;
  if most is not null then
    update public.game_crews set status = 'searching', search_at = now(), ask_at = now() + interval '45 seconds', room_id = null where id = c.id;
    return public.game_crew_state();
  end if;
  select coalesce(nullif(btrim(p.display_name), ''), p.username, 'Catpa') into who from public.profiles p where p.id = me;
  insert into public.game_rooms (game_id, host_id, name, visibility, code, min_players, max_players, settings, source)
  values (g.id, me, left(who, 60), 'private', public._game_code(), g.min_players, case when c.fill_seats then g.max_players else greatest(n, g.min_players) end, public._game_settings(g.id, '{}'::jsonb),
          -- a race starts by itself after a short countdown, like after a quick match; in any other room the leader starts
          case when coalesce((g.manifest->>'autoStart')::boolean, false) then 'matchmaking' else 'manual' end)
  returning id into rid;
  insert into public.game_room_participants (room_id, user_id, role, is_ready) select rid, u, 'player', true from unnest(people) u;
  update public.game_crews set room_id = rid, matched_at = now() where id = c.id;
  update public.game_crew_members set is_ready = false, wish = null where crew_id = c.id;
  perform public._crew_tell(array[c.id], rid, g.id);
  return public.game_crew_state();
end;
$$;

/* Anybody of the group may stop the search. */
create or replace function public.game_crew_stop() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); c public.game_crews;
begin
  c := public._crew_mine(me);
  perform public._crew_stop(c.id);
  return public.game_crew_state();
end;
$$;

/* The answer to "no rival found: play against the computer?" No = go on searching, ask again later. */
create or replace function public.game_crew_answer(computer boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me(); c public.game_crews; gid text;
begin
  perform public._check_rate('game_crew_act');
  select x.game_id into gid from public.game_crews x join public.game_crew_members m on m.crew_id = x.id where m.user_id = me;
  if gid is not null then perform pg_advisory_xact_lock(hashtext('game_match:' || gid)); end if;
  c := public._crew_mine(me);
  if c.leader_id <> me then raise exception 'crew_leader' using errcode = 'P0001'; end if;
  if c.status = 'searching' then
    if coalesce(computer, false) then
      if not c.allow_bots or c.ask_at > now() then raise exception 'not_allowed' using errcode = 'P0001'; end if;
      perform public._crew_match(c.game_id, c.id);
    else
      update public.game_crews set ask_at = now() + interval '45 seconds' where id = c.id;
    end if;
  end if;
  return public.game_crew_state();
end;
$$;

-- ---------------------------------------------------------------------------
-- What was there already
-- ---------------------------------------------------------------------------
-- The switch "game invitations" also covers an invitation to a group.
create or replace function public._notification_kind(typ text) returns text
language sql immutable set search_path = '' as $$
  -- the key in user_settings.notification_preferences; '' = only the master switch decides; null = always delivered (it is about the account itself)
  select case
    when typ in ('account_restricted', 'restriction_lifted', 'content_removed', 'report_update', 'appeal_decided') then null
    when typ in ('post_like', 'comment_like', 'post_comment', 'comment_reply', 'followed_tag_post') then 'posts'
    when typ in ('mention', 'post_mention') then 'mentions'
    when typ in ('game_invite', 'crew_invite') then 'game_invites'
    when typ in ('gift_received', 'level_up') then 'rewards'
    when typ in ('community_announcement', 'community_invite', 'community_join_request') then 'communities'
    when typ = 'event_starting_soon' then 'event_reminders'
    when typ = 'friend_request_received' then 'friend_requests'
    else ''
  end;
$$;

-- Quick match alone: while a group searches this game, somebody who has just come waits up to 30 seconds for it, then the usual way goes on.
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
  -- 1) An open quick-match room of this game with a free seat.
  for r in select * from public.game_rooms x
           where x.game_id = q.game_id and x.status = 'waiting' and x.visibility = 'public' and x.source = 'matchmaking' and x.stake = q.stake and x.settings @> q.wish
             -- at a chip table people of about the same strength meet; the longer the wait, the wider the search
             and (q.stake = 0 or abs(public._game_skill(x.host_id, x.game_id) - q.skill) <= public._game_tolerance(extract(epoch from now() - least(q.queued_at, x.created_at))))
             and x.created_at > now() - interval '10 minutes' and not public.is_blocked_between(x.host_id, q.user_id)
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
  want := least(g.max_players, 4);
  select coalesce(array_agg(x.user_id order by x.queued_at), '{}'::uuid[]) into others from (
    select w.user_id, w.queued_at from public.game_matchmaking_queue w
    where w.game_id = q.game_id and w.status = 'waiting' and w.id <> q.id and w.stake = q.stake and w.wish = q.wish
      and (q.stake = 0 or public._chips_refusal(w.user_id, w.game_id, w.stake) is null)
      and abs(w.skill - q.skill) <= public._game_tolerance(extract(epoch from now() - least(w.queued_at, q.queued_at)))
      and not public.is_blocked_between(w.user_id, q.user_id)
    order by w.queued_at limit want - 1) x;
  if cardinality(others) + 1 < greatest(2, g.min_players) then return null; end if;
  host := others[1];
  insert into public.game_rooms (game_id, host_id, name, visibility, code, min_players, max_players, settings, source, stake)
  values (g.id, host, 'Quick match', 'public', public._game_code(), coalesce(seats, greatest(2, g.min_players)), coalesce(seats, g.max_players),
          public._game_settings(g.id, q.wish), 'matchmaking', q.stake)
  returning id into rid;
  insert into public.game_room_participants (room_id, user_id, role, is_ready)
  select rid, u, 'player', true from unnest(others || q.user_id) u;
  update public.game_matchmaking_queue set status = 'matched', room_id = rid, matched_at = now()
   where status = 'waiting' and game_id = q.game_id and user_id = any (others || q.user_id);
  perform public._emit('inbox:' || u::text, 'game_matched', jsonb_build_object('room_id', rid)) from unnest(others || q.user_id) u;
  return rid;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke execute on function
  public._game_sides_plan(), public._crew_people(uuid), public._crew_mine(uuid), public._crew_stop(uuid), public._crew_out(uuid, uuid), public._crew_in(uuid, uuid),
  public._crew_json(public.game_crews, uuid), public._crew_play(text, uuid, uuid[], uuid[], int[], uuid[]), public._crew_tell(uuid[], uuid, text),
  public._crew_singles(text, uuid[], int), public._crew_match(text, uuid),
  public.game_crew_state(), public.game_crew_create(), public.game_crew_invite(uuid), public.game_crew_respond(uuid, boolean), public.game_crew_join(text), public.game_crew_leave(),
  public.game_crew_remove(uuid), public.game_crew_set(text, boolean, boolean), public.game_crew_say(boolean, text), public.game_crew_go(), public.game_crew_stop(), public.game_crew_answer(boolean)
  from public, anon, authenticated;
grant execute on function
  public.game_crew_state(), public.game_crew_create(), public.game_crew_invite(uuid), public.game_crew_respond(uuid, boolean), public.game_crew_join(text), public.game_crew_leave(),
  public.game_crew_remove(uuid), public.game_crew_set(text, boolean, boolean), public.game_crew_say(boolean, text), public.game_crew_go(), public.game_crew_stop(), public.game_crew_answer(boolean)
  to authenticated;
