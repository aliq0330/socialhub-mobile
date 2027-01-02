-- Sides in the waiting room of a team game (docs/GAME-GROUPS.md, "Sides in a room"): everybody in a room of friends sees and chooses which side they
-- play for, before the match. Until now only matches between groups (`game_rooms.sides`) had sides before the start; in every other room the order of
-- coming in decided, and nobody saw it.
--
-- `game_room_participants.team` (20270221000000_game_groups.sql) now holds the side in every room of a game with `manifest.crew`. Who comes in goes where
-- fewer people are. In a quick match nobody chooses, and the sides are levelled at the start. The engines read `settings.plan` as before.

/* Places on each side of this room; null = this game has no sides to choose. */
create or replace function public._room_side(r public.game_rooms) returns int
language sql stable security definer set search_path = '' as $$
  select least((g.manifest->'crew'->>'side')::int, (r.max_players + 1) / 2) from public.games g where g.id = r.game_id and g.manifest ? 'crew';
$$;

/* Who comes in gets a side. A match between groups brings its own. */
create or replace function public._room_side_in() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r   public.game_rooms;
  cap int;
  a   int;
  b   int;
begin
  if new.status <> 'joined' or new.role <> 'player' or (tg_op = 'UPDATE' and old.status = 'joined' and old.role = 'player') then return new; end if;
  select * into r from public.game_rooms x where x.id = new.room_id;
  cap := public._room_side(r);
  if r.sides is not null or cap is null then return new; end if;
  select count(*) filter (where p.team = 0), count(*) filter (where p.team = 1) into a, b
    from public.game_room_participants p where p.room_id = new.room_id and p.user_id <> new.user_id and p.status = 'joined' and p.role = 'player';
  if new.team is null or (case new.team when 0 then a else b end) >= cap then new.team := case when a <= b then 0 else 1 end; end if;
  return new;
end;
$$;
drop trigger if exists game_participants_side_in on public.game_room_participants;
create trigger game_participants_side_in before insert or update of status, role on public.game_room_participants for each row execute function public._room_side_in();

/* I go to the other side; the owner of the room may send somebody there. Is that side full, only the owner can change two people over: the one who came
   last there comes back. Nobody has to say "ready" again. */
create or replace function public.game_room_side(room uuid, side int, target uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._game_me();
  who  uuid := coalesce(target, me);
  r    public.game_rooms;
  p    public.game_room_participants;
  cap  int;
  back uuid;
begin
  perform public._check_rate('game_action');
  if side is null or side not in (0, 1) then raise exception 'invalid_action' using errcode = 'P0001'; end if;
  select * into r from public.game_rooms x where x.id = room for update;
  cap := public._room_side(r);
  select * into p from public.game_room_participants x where x.room_id = room and x.user_id = who and x.status = 'joined' and x.role = 'player';
  if r.id is null or p.user_id is null or cap is null or r.sides is not null or r.status <> 'waiting' or (who <> me and r.host_id <> me)
     or not exists (select 1 from public.game_room_participants x where x.room_id = room and x.user_id = me and x.status = 'joined')
     or exists (select 1 from public.game_halls h where h.room_id = room and h.kind = 'quick') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if p.team is not distinct from side then return; end if;
  if (select count(*) from public.game_room_participants x where x.room_id = room and x.status = 'joined' and x.role = 'player' and x.team = side) >= cap then
    if r.host_id <> me then raise exception 'room_full' using errcode = 'P0001'; end if;
    select x.user_id into back from public.game_room_participants x
     where x.room_id = room and x.status = 'joined' and x.role = 'player' and x.team = side and x.user_id <> me order by x.joined_at desc, x.user_id desc limit 1;
    if back is null then raise exception 'room_full' using errcode = 'P0001'; end if;
    update public.game_room_participants x set team = 1 - side where x.room_id = room and x.user_id = back;
  end if;
  update public.game_room_participants x set team = side where x.room_id = room and x.user_id = who;
  update public.game_rooms x set last_activity_at = now() where x.id = room;
  perform public._game_emit(room, 'lobby');
end;
$$;

/* What the waiting room shows: places on a side, who is on which, and whether one may change. Nothing when the people play together against the computer. */
create or replace function public._room_sides_json(r public.game_rooms) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when r.status not in ('waiting', 'completed') or public._room_side(r) is null or (r.sides is null and r.settings->>'sides' = 'together') then '{}'::jsonb
    else jsonb_build_object('sides', jsonb_build_object(
      'places', case when r.sides is null then to_jsonb(array[public._room_side(r), public._room_side(r)]) else to_jsonb(r.sides) end,
      'choose', r.sides is null and not exists (select 1 from public.game_halls h where h.room_id = r.id and h.kind = 'quick'),
      'teams', (select coalesce(jsonb_object_agg(p.user_id::text, p.team), '{}'::jsonb) from public.game_room_participants p
                 where p.room_id = r.id and p.status = 'joined' and p.role = 'player' and p.team is not null))) end;
$$;

create or replace function public._game_lobby_of(r public.game_rooms) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('auto_start_at', r.auto_start_at) || public._hall_json(r) || public._room_sides_json(r)
      || case when r.game_id = 'racing' then jsonb_build_object('cars', (
           select coalesce(jsonb_object_agg(c.user_id::text, jsonb_build_object('vehicle_id', c.vehicle_id, 'paint', c.paint)), '{}'::jsonb)
           from public.racing_lobby_cars c
           join public.game_room_participants p on p.room_id = c.room_id and p.user_id = c.user_id and p.status = 'joined' and p.role = 'player'
           where c.room_id = r.id))
         else '{}'::jsonb end;
$$;

-- As in 20270221000000_game_groups.sql for a match between groups (`sides`); new: every other room of a team game writes the sides its people stand on.
create or replace function public._game_sides_plan() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r     public.game_rooms;
  n     int[] := array[0, 0];
  teams int[] := '{}';
  t     int;
  u     uuid;
  plan  text;
  bots  boolean;
  seats int;
  many  int := cardinality(new.players);
  least_ int;
  big   int;
begin
  select * into r from public.game_rooms where id = new.room_id;
  if public._room_side(r) is null or (r.sides is null and (r.settings->>'sides' = 'together' or many < 2)) then return new; end if;
  foreach u in array new.players loop
    t := null;
    select p.team into t from public.game_room_participants p where p.room_id = r.id and p.user_id = u;
    if t is not null then n[t + 1] := n[t + 1] + 1; end if;
    teams := teams || t;
  end loop;
  -- somebody who came later (play again) goes where more places are free
  for i in 1..cardinality(teams) loop
    if teams[i] is null then
      teams[i] := case when coalesce(r.sides[1], 4) - n[1] >= coalesce(r.sides[2], 4) - n[2] then 0 else 1 end;
      n[teams[i] + 1] := n[teams[i] + 1] + 1;
    end if;
  end loop;
  bots := coalesce((select (g.manifest->'crew'->>'bots')::boolean from public.games g where g.id = r.game_id), false);
  if r.sides is not null then
    plan := array_to_string(teams, '');
    if bots then plan := plan || repeat('0', greatest(0, r.sides[1] - n[1])) || repeat('1', greatest(0, r.sides[2] - n[2])); end if;
  else
    -- the hall has written how many figures play, with the computer's; without a hall only the people do
    seats := many;
    if bots and exists (select 1 from public.game_halls h where h.room_id = r.id) then seats := greatest(many, least(8, length(coalesce(r.settings->>'plan', '')))); end if;
    if seats = many then
      -- nobody fills a side up: a side is never empty (two people in a game where one explains and one guesses); in a quick match and at a chip table they are level
      least_ := case when r.stake > 0 or exists (select 1 from public.game_halls h where h.room_id = r.id and h.kind = 'quick') then many / 2 when bots then 1 else least(2, many / 2) end;
      while least(n[1], n[2]) < least_ loop
        big := case when n[1] > n[2] then 0 else 1 end;
        for i in reverse many..1 loop
          if teams[i] = big then teams[i] := 1 - big; exit; end if;
        end loop;
        n[big + 1] := n[big + 1] - 1;
        n[2 - big] := n[2 - big] + 1;
      end loop;
    end if;
    plan := array_to_string(teams, '');
    while length(plan) < seats loop
      t := case when n[1] <= n[2] then 0 else 1 end;
      plan := plan || t::text;
      n[t + 1] := n[t + 1] + 1;
    end loop;
  end if;
  new.state := jsonb_set(new.state, '{settings}', coalesce(new.state->'settings', '{}'::jsonb) || jsonb_build_object('plan', plan));
  update public.game_rooms set settings = settings || jsonb_build_object('plan', plan) where id = r.id;
  return new;
end;
$$;

/* The faces of the people in my room: whoever plays together sees each other as they are, friends or not (as in a group, 20270225000000_hosted_rooms.sql).
   Only what the round picture is drawn from, never the whole avatar. */
create or replace function public.game_room_faces(room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  return (select coalesce(jsonb_object_agg(a.user_id::text, (select jsonb_object_agg(k, a.creator_config->k)
      from unnest(array['sex', 'faceId', 'skinTone', 'top', 'bottom', 'hair', 'hairColor', 'beard', 'mustache', 'beardColor', 'glasses', 'frameColor', 'lensColor']) k where a.creator_config ? k)), '{}'::jsonb)
    from public.game_room_participants mine
    join public.game_room_participants p on p.room_id = mine.room_id and p.status = 'joined'
    join public.avatars a on a.user_id = p.user_id
   where mine.room_id = room and mine.user_id = me and mine.status = 'joined' and a.creator_config is not null
     and (a.user_id = me or not public.is_blocked_between(a.user_id, me)));
end;
$$;

-- People who are waiting in such a room right now.
update public.game_room_participants p set team = x.t from (
  select q.room_id, q.user_id, ((row_number() over (partition by q.room_id order by q.joined_at, q.user_id) - 1) % 2)::smallint as t
    from public.game_room_participants q join public.game_rooms r on r.id = q.room_id
   where q.status = 'joined' and q.role = 'player' and q.team is null and r.sides is null and r.status in ('waiting', 'completed') and public._room_side(r) is not null) x
 where p.room_id = x.room_id and p.user_id = x.user_id;

revoke all on function public._room_side(public.game_rooms), public._room_side_in(), public._room_sides_json(public.game_rooms), public._game_lobby_of(public.game_rooms), public._game_sides_plan() from public, anon, authenticated;
revoke all on function public.game_room_side(uuid, int, uuid), public.game_room_faces(uuid) from public, anon;
grant execute on function public.game_room_side(uuid, int, uuid), public.game_room_faces(uuid) to authenticated;
