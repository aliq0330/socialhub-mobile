-- Takes 20270402000000_room_sides.sql back: only matches between groups have sides before the start. `team` of ordinary rooms is emptied.
drop trigger if exists game_participants_side_in on public.game_room_participants;
drop function if exists public._room_side_in();
drop function if exists public.game_room_side(uuid, int, uuid);
drop function if exists public.game_room_faces(uuid);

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

update public.game_room_participants p set team = null from public.game_rooms r where r.id = p.room_id and r.sides is null and p.team is not null;
drop function if exists public._room_sides_json(public.game_rooms);
drop function if exists public._room_side(public.game_rooms);
