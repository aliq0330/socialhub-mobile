-- Undo 20270215000000_open_rooms.sql: rooms cost nothing and have no clock again; the functions are those of the migration before.
-- Coins already paid stay in the ledger. Rooms that are open now stay open (without a clock); hostless ones close.
drop trigger if exists game_rooms_time on public.game_rooms;
drop trigger if exists game_rooms_over on public.game_rooms;
drop trigger if exists room_participants_owner on public.room_participants;
drop function if exists public.open_private_room(text, text, integer, text, integer, uuid, integer, text, jsonb);
drop function if exists public.extend_room(uuid, integer, uuid, integer);
drop function if exists public.place_price_list();

CREATE OR REPLACE FUNCTION public._reconcile_room(rid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r  public.virtual_rooms;
  nh uuid;
begin
  update public.room_participants
     set left_at = now(), left_reason = 'timeout'
   where room_id = rid and left_at is null and last_seen_at <= now() - public.room_stale_after();

  select * into r from public.virtual_rooms where id = rid;
  if not found or r.status = 'closed' then return; end if;

  if r.host_id is null or not exists (
    select 1 from public.room_participants p where p.room_id = rid and p.user_id = r.host_id and p.left_at is null
  ) then
    -- Prefer a moderator, then whoever has been here longest.
    select p.user_id into nh
      from public.room_participants p
     where p.room_id = rid and p.left_at is null
     order by exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = p.user_id) desc, p.joined_at asc
     limit 1;
    -- A room nobody has ever joined yet (being created) is left alone; an emptied room is closed.
    if nh is null then
      if exists (select 1 from public.room_participants p where p.room_id = rid) then
      update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where id = rid;
      update public.world_events set status = case when status = 'live' then 'ended' else status end where room_id = rid;
      end if;
    else
      update public.virtual_rooms set host_id = nh, updated_at = now() where id = rid;
      delete from public.room_moderators where room_id = rid and user_id = nh;
    end if;
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.create_room(venue text, room_name text, capacity integer, access_mode text DEFAULT 'public'::text, room_password text DEFAULT NULL::text, room_settings jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me  uuid := (select auth.uid());
  rid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if venue is null or venue !~ '^[a-z0-9][a-z0-9-]{1,63}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if room_name is null or char_length(btrim(room_name)) not between 1 and 60 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if capacity is null or capacity not between 2 and 200 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode not in ('public', 'friends', 'invite', 'password') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode = 'password' and (room_password is null or char_length(room_password) not between 4 and 64) then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(room_settings, '{}'::jsonb)) <> 'object' then raise exception 'invalid_input' using errcode = 'P0001'; end if;

  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  if (select count(*) from public.virtual_rooms r where r.host_id = me and r.status <> 'closed') >= 3 then
    raise exception 'too_many_rooms' using errcode = 'P0001';
  end if;

  insert into public.virtual_rooms (venue_id, name, host_id, max_capacity, access, password_hash, settings)
  values (venue, btrim(room_name), me, capacity, access_mode,
          case when access_mode = 'password' then extensions.crypt(room_password, extensions.gen_salt('bf')) end,
          coalesce(room_settings, '{}'::jsonb))
  returning id into rid;

  return public._join_room(me, rid, room_password);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.quick_join(venue text, capacity integer DEFAULT 25, new_room_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me  uuid := (select auth.uid());
  rid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if venue is null or venue !~ '^[a-z0-9][a-z0-9-]{1,63}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;

  select r.id into rid
    from public.virtual_rooms r
   where r.venue_id = venue and r.status = 'open' and r.access = 'public'
     and not public.is_blocked_between(me, r.host_id)
     and not exists (select 1 from public.room_bans b where b.room_id = r.id and b.user_id = me and (b.expires_at is null or b.expires_at > now()))
     and (select count(*) from public.room_participants p
           where p.room_id = r.id and p.left_at is null and p.last_seen_at > now() - public.room_stale_after()) < r.max_capacity
   order by (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null) desc, r.created_at asc
   limit 1;

  if rid is null then
    return public.create_room(venue, coalesce(nullif(btrim(new_room_name), ''), 'Open room'), capacity, 'public');
  end if;
  begin
    return public._join_room(me, rid, null);
  exception when others then
    -- The chosen room filled up or closed between choosing and joining: open a fresh one instead.
    if sqlerrm in ('room_full', 'room_closed', 'room_locked') then
      return public.create_room(venue, coalesce(nullif(btrim(new_room_name), ''), 'Open room'), capacity, 'public');
    end if;
    raise;
  end;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.heartbeat_room(rid uuid, session uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := (select auth.uid());
  p  public.room_participants;
  r  public.virtual_rooms;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into p from public.room_participants where room_id = rid and user_id = me order by joined_at desc limit 1;
  if not found then raise exception 'not_in_room' using errcode = 'P0001'; end if;
  if p.left_at is not null then
    raise exception '%', case p.left_reason
      when 'kicked' then 'removed' when 'banned' then 'removed'
      when 'room_closed' then 'room_closed' when 'moved' then 'moved'
      when 'timeout' then 'timed_out' else 'not_in_room' end using errcode = 'P0001';
  end if;
  if p.session_id <> session then raise exception 'session_replaced' using errcode = 'P0001'; end if;

  update public.room_participants set last_seen_at = now() where id = p.id;
  perform public._reconcile_room(rid);
  select * into r from public.virtual_rooms where id = rid;
  return jsonb_build_object(
    'status', r.status, 'host_id', r.host_id, 'muted_until', p.muted_until,
    'participants', (select count(*) from public.room_participants x where x.room_id = rid and x.left_at is null)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.room_page(venue text, lim integer DEFAULT 20, search text DEFAULT NULL::text, only_ text DEFAULT NULL::text, room uuid DEFAULT NULL::uuid, seen text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me   uuid := (select auth.uid());
  term text := nullif(lower(btrim(left(coalesce(search, ''), 60))), '');
  size integer := greatest(1, least(coalesce(lim, 20), 200));
  rr   record;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if venue is null or (only_ is not null and only_ not in ('friends', 'mine')) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  -- as in list_rooms: who has been away too long is taken out first
  for rr in
    select distinct p.room_id as id from public.room_participants p join public.virtual_rooms r on r.id = p.room_id
     where p.left_at is null and p.last_seen_at <= now() - public.room_stale_after() and r.status <> 'closed' and r.venue_id = venue and (room is null or r.id = room)
     limit 200
  loop
    perform public._reconcile_room(rr.id);
  end loop;
  return public._if_changed((
    with seen_rooms as materialized (
      select r.*, (select count(*)::integer from public.room_participants p where p.room_id = r.id and p.left_at is null) as people
        from public.virtual_rooms r
       where r.status <> 'closed' and r.venue_id = venue and (room is null or r.id = room) and public.can_see_room(r.id)
    ), wanted as materialized (
      select r.* from seen_rooms r
       where (term is null or position(term in lower(r.name)) > 0)
         and (only_ is null or (only_ = 'mine' and r.host_id = me)
              or (only_ = 'friends' and (r.access = 'friends' or exists (
                    select 1 from public.room_participants p where p.room_id = r.id and p.left_at is null and p.user_id <> me and public.are_friends(p.user_id, me) and not public.is_blocked_between(p.user_id, me)))))
       order by r.created_at desc, r.id limit size + 1
    )
    select jsonb_build_object(
      'total', (select count(*) from seen_rooms), 'inside', (select coalesce(sum(people), 0) from seen_rooms), 'more', (select count(*) from wanted) > size,
      'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'venue_id', w.venue_id, 'name', w.name, 'host_id', w.host_id, 'max_capacity', w.max_capacity,
                  'participant_count', w.people, 'access', w.access, 'status', w.status, 'event_id', w.event_id, 'created_at', w.created_at) order by w.created_at desc, w.id), '[]'::jsonb)
                  from (select * from wanted order by created_at desc, id limit size) w))), seen);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.is_room_staff(rid uuid, uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.virtual_rooms r where r.id = rid and r.host_id = uid)
      or exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = uid);
$function$
;

CREATE OR REPLACE FUNCTION public.can_see_room(rid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.virtual_rooms r
    where r.id = rid and r.status <> 'closed'
      and (
        r.host_id = (select auth.uid())
        or public.in_room(r.id, (select auth.uid()))
        or public.is_invited(r.id, (select auth.uid()))
        or (
          not public.is_blocked_between((select auth.uid()), r.host_id)
          and (r.access in ('public', 'password')
               or (r.access = 'friends' and public.are_friends(r.host_id, (select auth.uid()))))
        )
      )
  );
$function$
;

drop function if exists public._open_private(uuid, text, text, integer, text, text, integer, uuid, integer, jsonb);
drop function if exists public._venue_open(text);
drop function if exists public._sweep_rooms(text);
drop function if exists public._room_owner_back();
drop function if exists public._game_room_over();
drop function if exists public._game_room_time();
drop function if exists public._room_time(uuid);
drop function if exists public._room_clock(uuid);
drop function if exists public._shut_room(uuid);
drop function if exists public._room_time_up(uuid);
drop function if exists public._place_pay(uuid, text, integer, text, jsonb);

update public.room_participants p set left_at = now(), left_reason = 'room_closed' from public.virtual_rooms r where r.id = p.room_id and p.left_at is null and r.host_id is null and r.kind = 'open';
update public.virtual_rooms set status = 'closed', closed_at = now() where host_id is null and kind = 'open' and status <> 'closed';
drop index if exists public.virtual_rooms_request_idx;
drop index if exists public.virtual_rooms_open_number_idx;
drop index if exists public.virtual_rooms_expiry_idx;
alter table public.virtual_rooms drop constraint if exists virtual_rooms_kind_check;
alter table public.virtual_rooms drop column if exists kind, drop column if exists number, drop column if exists owner_id, drop column if exists expires_at,
  drop column if exists closing_at, drop column if exists request;
drop table if exists public.venue_doors;
drop table if exists public.place_prices;
