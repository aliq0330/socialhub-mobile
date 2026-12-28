-- Undo 20270224000000_hosted_rooms.sql: seats, spectators, waiting lists and the group chat go; the functions are those of the migrations before.
-- Coins already paid stay in the ledger. The rooms that belonged to nobody stay closed; new ones open again by themselves.
drop trigger if exists virtual_rooms_shape on public.virtual_rooms;
drop trigger if exists virtual_rooms_password on public.virtual_rooms;
drop trigger if exists club_state_seat on public.club_state;
drop trigger if exists room_participants_gone on public.room_participants;
drop trigger if exists room_participants_owner on public.room_participants;
drop trigger if exists club_queue_watching on public.club_queue;
drop trigger if exists game_rooms_watching on public.game_rooms;
drop trigger if exists game_room_participants_watching on public.game_room_participants;
drop trigger if exists room_messages_watching on public.room_messages;
drop trigger if exists game_crews_hint on public.game_crews;
drop trigger if exists game_crew_members_hint on public.game_crew_members;
do $$ begin if to_regclass('realtime.messages') is not null then execute 'drop policy if exists crew_topic_receive on realtime.messages'; end if; end $$;
update public.room_participants set left_at = now(), left_reason = 'left' where watching and left_at is null;
update public.room_participants set left_reason = 'left' where left_reason = 'watch_off';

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
  perform public._room_clock(rid);

  select * into r from public.virtual_rooms where id = rid;
  if not found or r.status = 'closed' then return; end if;

  if r.kind = 'open' then
    -- nobody's room: it goes away when the last one has left
    if exists (select 1 from public.room_participants p where p.room_id = rid)
       and not exists (select 1 from public.room_participants p where p.room_id = rid and p.left_at is null) then
      perform public._shut_room(rid);
    end if;
    return;
  end if;

  if r.host_id is null or not exists (
    select 1 from public.room_participants p where p.room_id = rid and p.user_id = r.host_id and p.left_at is null
  ) then
    -- Prefer a moderator, then whoever has been here longest.
    select p.user_id into nh
      from public.room_participants p
     where p.room_id = rid and p.left_at is null
     order by exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = p.user_id) desc, p.joined_at asc
     limit 1;
    -- A room nobody has ever joined yet (being created) is left alone; an emptied room is closed, a paid one waits for its owner until its time is up.
    if nh is null then
      if exists (select 1 from public.room_participants p where p.room_id = rid) then
        if r.kind in ('private', 'wedding') and r.expires_at > now() then
          update public.virtual_rooms set host_id = owner_id, updated_at = now() where id = rid and host_id is distinct from owner_id;
        else
          update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where id = rid;
          update public.world_events set status = case when status = 'live' then 'ended' else status end where room_id = rid;
        end if;
      end if;
    else
      update public.virtual_rooms set host_id = nh, updated_at = now() where id = rid;
      delete from public.room_moderators where room_id = rid and user_id = nh;
    end if;
  end if;
end;
$function$

;

CREATE OR REPLACE FUNCTION public._room_owner_back()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.virtual_rooms set host_id = new.user_id, updated_at = now()
   where id = new.room_id and kind in ('private', 'wedding') and owner_id = new.user_id and host_id is distinct from new.user_id;
  return null;
end;
$function$

;

CREATE OR REPLACE FUNCTION public._sweep_rooms(venue text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare rr record;
begin
  for rr in
    select r.id from public.virtual_rooms r where r.status <> 'closed' and r.expires_at is not null and r.expires_at <= now() and (venue is null or r.venue_id = venue)
    union
    select distinct p.room_id from public.room_participants p join public.virtual_rooms r on r.id = p.room_id
     where p.left_at is null and p.last_seen_at <= now() - public.room_stale_after() and r.status <> 'closed' and (venue is null or r.venue_id = venue)
    limit 200
  loop
    perform public._reconcile_room(rr.id);
  end loop;
end;
$function$

;

CREATE OR REPLACE FUNCTION public._room_state(rid uuid, uid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'room_id', r.id, 'host_id', r.host_id, 'status', r.status, 'session_id', p.session_id, 'joined_at', p.joined_at
  )
  from public.virtual_rooms r
  join public.room_participants p on p.room_id = r.id and p.user_id = uid and p.left_at is null
  where r.id = rid;
$function$

;

CREATE OR REPLACE FUNCTION public._join_room(me uuid, rid uuid, pw text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r        public.virtual_rooms;
  existing public.room_participants;
  live     integer;
  staff    boolean;
  invited  boolean;
  old      record;
begin
  -- One join at a time per user, so two devices racing cannot end up in two rooms.
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));

  -- Lock the room row: capacity checks of simultaneous joins are serialised here.
  select * into r from public.virtual_rooms where id = rid for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._reconcile_room(rid);
  select * into r from public.virtual_rooms where id = rid;
  if r.status = 'closed' then raise exception 'room_closed' using errcode = 'P0001'; end if;

  if exists (select 1 from public.room_bans b where b.room_id = rid and b.user_id = me and (b.expires_at is null or b.expires_at > now())) then
    raise exception 'banned' using errcode = 'P0001';
  end if;

  -- Already here (reconnect, or a second device): hand out a NEW session; the old one is refused from now on.
  select * into existing from public.room_participants p where p.room_id = rid and p.user_id = me and p.left_at is null;
  if found then
    update public.room_participants set session_id = gen_random_uuid(), last_seen_at = now() where id = existing.id;
    return public._room_state(rid, me);
  end if;

  staff := public.is_room_staff(rid, me);
  invited := public.is_invited(rid, me);
  if not staff then
    if public.is_blocked_between(me, r.host_id) then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if r.status = 'locked' and not invited then raise exception 'room_locked' using errcode = 'P0001'; end if;
    if r.access = 'friends' and not (invited or public.are_friends(r.host_id, me)) then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if r.access = 'invite' and not invited then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    if r.access = 'password' and not invited then
      if pw is null or pw = '' then raise exception 'password_required' using errcode = 'P0001'; end if;
      if extensions.crypt(pw, r.password_hash) <> r.password_hash then raise exception 'wrong_password' using errcode = 'P0001'; end if;
    end if;
  end if;

  select count(*) into live from public.room_participants p where p.room_id = rid and p.left_at is null;
  if live >= r.max_capacity then raise exception 'room_full' using errcode = 'P0001'; end if;

  -- Only now leave whatever room the user was in.
  for old in
    select p.id, p.room_id from public.room_participants p where p.user_id = me and p.left_at is null
  loop
    update public.room_participants set left_at = now(), left_reason = 'moved' where id = old.id;
    perform public._reconcile_room(old.room_id);
  end loop;

  insert into public.room_participants (room_id, user_id) values (rid, me);
  return public._room_state(rid, me);
end;
$function$

;

CREATE OR REPLACE FUNCTION public._room_time(rid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('kind', r.kind, 'number', r.number, 'expires_at', r.expires_at, 'closing_at', r.closing_at, 'now', now()) from public.virtual_rooms r where r.id = rid;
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
  ) || public._room_time(rid);
end;
$function$

;

CREATE OR REPLACE FUNCTION public.list_room_participants(rid uuid)
 RETURNS TABLE(user_id uuid, username text, display_name text, avatar_url text, joined_at timestamp with time zone, is_host boolean, is_moderator boolean, muted boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public.in_room(rid, me) then raise exception 'not_in_room' using errcode = 'P0001'; end if;
  return query
    select p.user_id, pr.username, pr.display_name, pr.avatar_url, p.joined_at,
           (r.host_id = p.user_id),
           exists (select 1 from public.room_moderators m where m.room_id = rid and m.user_id = p.user_id),
           (p.muted_until is not null and p.muted_until > now())
      from public.room_participants p
      join public.profiles pr on pr.id = p.user_id
      join public.virtual_rooms r on r.id = p.room_id
     where p.room_id = rid and p.left_at is null
       and (p.user_id = me or not public.is_blocked_between(p.user_id, me))
     order by p.joined_at;
end;
$function$

;

CREATE OR REPLACE FUNCTION public._open_private(me uuid, venue text, room_name text, capacity integer, access_mode text, room_password text, hours integer, key uuid, expected integer, room_settings jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare rid uuid; paid boolean;
begin
  if room_name is null or char_length(btrim(room_name)) not between 1 and 60 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if capacity is null or capacity not between 2 and 200 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if hours is null or hours not between 1 and 3 or key is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode is null or access_mode not in ('public', 'friends', 'invite', 'password') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode = 'password' and (room_password is null or char_length(room_password) not between 4 and 64) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if jsonb_typeof(coalesce(room_settings, '{}'::jsonb)) <> 'object' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._venue_open(venue);

  perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  -- A room in the house stays what it was: free, without a clock, three at a time.
  if venue = 'home' then
    if (select count(*) from public.virtual_rooms r where r.host_id = me and r.status <> 'closed' and r.kind = 'free') >= 3 then raise exception 'too_many_rooms' using errcode = 'P0001'; end if;
    insert into public.virtual_rooms (venue_id, name, host_id, max_capacity, access, password_hash, settings)
    values (venue, btrim(room_name), me, capacity, access_mode,
            case when access_mode = 'password' then extensions.crypt(room_password, extensions.gen_salt('bf')) end, coalesce(room_settings, '{}'::jsonb))
    returning id into rid;
    return public._join_room(me, rid, room_password);
  end if;
  -- the answer was lost: the room is there and paid
  select r.id into rid from public.virtual_rooms r where r.request = key and r.owner_id = me and r.status <> 'closed';
  if rid is not null then return public._join_room(me, rid, room_password); end if;
  for rid in select r.id from public.virtual_rooms r where r.owner_id = me and r.kind = 'private' and r.status <> 'closed' and r.expires_at <= now() loop
    perform public._reconcile_room(rid);
  end loop;
  if exists (select 1 from public.virtual_rooms r where r.owner_id = me and r.kind = 'private' and r.status <> 'closed') then
    raise exception 'too_many_rooms' using errcode = 'P0001';
  end if;
  paid := public._place_pay(me, 'room_' || hours, expected, 'room:' || key::text, jsonb_build_object('venue', venue));
  if not paid then raise exception 'room_closed' using errcode = 'P0001'; end if;
  insert into public.virtual_rooms (venue_id, name, host_id, owner_id, max_capacity, access, password_hash, settings, kind, expires_at, request)
  values (venue, btrim(room_name), me, me, capacity, access_mode,
          case when access_mode = 'password' then extensions.crypt(room_password, extensions.gen_salt('bf')) end,
          coalesce(room_settings, '{}'::jsonb), 'private', now() + make_interval(hours => hours), key)
  returning id into rid;
  return public._join_room(me, rid, room_password);
end;
$function$

;

CREATE OR REPLACE FUNCTION public.extend_room(rid uuid, hours integer, request uuid, expected integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := (select auth.uid()); r public.virtual_rooms;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if hours is null or hours not between 1 and 3 or request is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into r from public.virtual_rooms where id = rid for update;
  if not found or r.status = 'closed' then raise exception 'room_closed' using errcode = 'P0001'; end if;
  if r.kind <> 'private' or r.host_id is distinct from me then raise exception 'forbidden' using errcode = 'P0001'; end if;
  -- six hours in all: a room is an evening, not a flat
  if greatest(r.expires_at, now()) + make_interval(hours => hours) > r.created_at + interval '6 hours 10 minutes' then raise exception 'room_too_long' using errcode = 'P0001'; end if;
  if public._place_pay(me, 'room_' || hours, expected, 'roomtime:' || request::text, jsonb_build_object('room', rid)) then
    update public.virtual_rooms set expires_at = greatest(expires_at, now()) + make_interval(hours => hours), closing_at = null, updated_at = now() where id = rid returning * into r;
  end if;
  return public._room_time(rid);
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
  tries integer := 0;
  n   integer;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  perform public._venue_open(venue);
  perform public._sweep_rooms(venue);
  loop
    tries := tries + 1;
    select x.id into rid from (
      select r.id, r.max_capacity, r.created_at,
             (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null) as people,
             (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null and p.user_id <> me and public.are_friends(me, p.user_id)) as friends,
             exists (select 1 from public.room_participants p where p.room_id = r.id and p.left_at is null and p.user_id <> me and public.is_blocked_between(me, p.user_id)) as unwanted
        from public.virtual_rooms r
       where r.venue_id = venue and r.kind = 'open' and r.status = 'open'
         and not exists (select 1 from public.room_bans b where b.room_id = r.id and b.user_id = me and (b.expires_at is null or b.expires_at > now()))
    ) x where x.people < x.max_capacity order by x.unwanted, x.friends desc, x.people desc, x.created_at limit 1;

    if rid is null then
      -- one at a time per venue, so two people who come at once share the new room
      perform pg_advisory_xact_lock(hashtextextended('open_room:' || venue, 0));
      select r.id into rid from public.virtual_rooms r
       where r.venue_id = venue and r.kind = 'open' and r.status = 'open' and r.created_at > now() - interval '20 seconds'
         and (select count(*) from public.room_participants p where p.room_id = r.id and p.left_at is null) < r.max_capacity
         and not exists (select 1 from public.room_participants p where p.room_id = r.id and p.left_at is null and public.is_blocked_between(me, p.user_id))
       limit 1;
      if rid is null then
        select min(g) into n from generate_series(1, 500) g
         where not exists (select 1 from public.virtual_rooms r where r.venue_id = venue and r.kind = 'open' and r.status <> 'closed' and r.number = g);
        insert into public.virtual_rooms (venue_id, name, host_id, max_capacity, access, kind, number)
        values (venue, left(coalesce((select d.title from public.venue_doors d where d.venue_id = venue), 'Oda'), 50) || ' ' || n, null, greatest(2, least(coalesce(quick_join.capacity, 25), 60)), 'public', 'open', n)
        returning id into rid;
      end if;
    end if;
    begin
      return public._join_room(me, rid, null);
    exception when others then
      -- filled up or closed between choosing and joining: look again
      if sqlerrm not in ('room_full', 'room_closed', 'room_locked') or tries >= 4 then raise; end if;
      rid := null;
    end;
  end loop;
end;
$function$

;

CREATE OR REPLACE FUNCTION public.set_moderator(rid uuid, target uuid, make_moderator boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.virtual_rooms r where r.id = rid and r.host_id = me and r.status <> 'closed') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if target = me then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if make_moderator then
    if not public.in_room(rid, target) then raise exception 'not_found' using errcode = 'P0001'; end if;
    insert into public.room_moderators (room_id, user_id, granted_by) values (rid, target, me) on conflict do nothing;
  else
    delete from public.room_moderators where room_id = rid and user_id = target;
  end if;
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
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if venue is null or (only_ is not null and only_ not in ('friends', 'mine')) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._sweep_rooms(venue);
  return public._if_changed((
    with seen_rooms as materialized (
      select r.*, (select count(*)::integer from public.room_participants p where p.room_id = r.id and p.left_at is null) as people
        from public.virtual_rooms r
       where r.status <> 'closed' and r.venue_id = venue and (room is null or r.id = room) and public.can_see_room(r.id)
    ), wanted as materialized (
      select r.* from seen_rooms r
       where (term is null or position(term in lower(r.name)) > 0)
         and (only_ is null or (only_ = 'mine' and (r.host_id = me or r.owner_id = me))
              or (only_ = 'friends' and (r.access = 'friends' or exists (
                    select 1 from public.room_participants p where p.room_id = r.id and p.left_at is null and p.user_id <> me and public.are_friends(p.user_id, me) and not public.is_blocked_between(p.user_id, me)))))
       order by r.created_at desc, r.id limit size + 1
    )
    select jsonb_build_object(
      'total', (select count(*) from seen_rooms), 'inside', (select coalesce(sum(people), 0) from seen_rooms), 'more', (select count(*) from wanted) > size,
      'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'venue_id', w.venue_id, 'name', w.name, 'host_id', w.host_id, 'max_capacity', w.max_capacity,
                  'participant_count', w.people, 'access', w.access, 'status', w.status, 'event_id', w.event_id, 'created_at', w.created_at,
                  'kind', w.kind, 'number', w.number, 'expires_at', w.expires_at, 'closing_at', w.closing_at, 'owner_id', w.owner_id) order by w.created_at desc, w.id), '[]'::jsonb)
                  from (select * from wanted order by created_at desc, id limit size) w))), seen);
end;
$function$

;

CREATE OR REPLACE FUNCTION public.wedding_enter(wedding uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid := public._wedding_me('wedding_action'); w public.weddings; c public.couples; rid uuid; g uuid;
begin
  select * into w from public.weddings x where x.id = wedding for update;
  if not found or w.status = 'cancelled' or not public._wedding_known(w, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into c from public.couples x where x.id = w.couple_id;
  if not exists (select 1 from public.virtual_rooms v where v.id = w.room_id and v.status <> 'closed') then
    if w.status = 'done' then raise exception 'room_closed' using errcode = 'P0001'; end if;
    if me not in (c.a, c.b) then raise exception 'wedding_not_open' using errcode = 'P0001'; end if;
    if now() < w.starts_at - interval '15 minutes' then raise exception 'wedding_early' using errcode = 'P0001'; end if;
    insert into public.virtual_rooms (venue_id, name, host_id, owner_id, max_capacity, access, kind, expires_at, request)
    values ('wedding-registry-office', left(public._shown_name(c.a), 27) || ' & ' || left(public._shown_name(c.b), 27),
            me, me, 60, 'invite', 'wedding', greatest(now(), w.starts_at) + interval '2 hours', gen_random_uuid())
    returning id into rid;
    update public.weddings set room_id = rid, status = 'open', step = 'gather', step_at = now(), signed_1 = false, signed_2 = false where id = w.id returning * into w;
    for g in select x.user_id from public.wedding_guests x where x.wedding_id = w.id union select case when c.a = me then c.b else c.a end loop
      perform public._notify(g, 'wedding_open', jsonb_build_object('sender_name', public._shown_name(me), 'actor_id', me, 'partner', public._shown_name(case when c.a = me then c.b else c.a end), 'wedding_id', w.id), 'wopen:' || rid::text);
    end loop;
  end if;
  -- their own key (invited_by = themselves): the invitation was already checked above, and no second notice is sent
  insert into public.room_invites (room_id, user_id, invited_by) values (w.room_id, me, me) on conflict do nothing;
  return public._join_room(me, w.room_id, null);
end;
$function$

;

CREATE OR REPLACE FUNCTION public._wedding_step(wid uuid, to_ text, at_ timestamp with time zone)
 RETURNS weddings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare w public.weddings;
begin
  update public.weddings set step = to_, step_at = at_ where id = wid returning * into w;
  if to_ = 'pronounce' then
    update public.couples set status = 'married', married_at = now() where id = w.couple_id and status = 'engaged';
    update public.weddings set status = 'done', guests = (select count(distinct p.user_id) from public.room_participants p join public.couples c on c.id = w.couple_id where p.room_id = w.room_id and p.user_id not in (c.a, c.b))
     where id = wid returning * into w;
  elsif to_ = 'bouquet' then
    update public.weddings set bouquet_to = (select p.user_id from public.room_participants p join public.couples c on c.id = w.couple_id
       where p.room_id = w.room_id and p.left_at is null and p.user_id not in (c.a, c.b) order by random() limit 1) where id = wid returning * into w;
  end if;
  return w;
end;
$function$

;

CREATE OR REPLACE FUNCTION public._crew_json(c game_crews, viewer uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$

;

CREATE OR REPLACE FUNCTION public.game_crew_state()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$

;

CREATE OR REPLACE FUNCTION public.voice_access(topic text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := (select auth.uid());
  rid uuid;
  mine public.game_room_participants;
  r public.game_rooms;
  s record;
begin
  if me is null or topic !~ '^game:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('ok', false); end if;
  rid := substr(topic, 6)::uuid;
  select * into mine from public.game_room_participants p where p.room_id = rid and p.user_id = me and p.status = 'joined';
  select * into r from public.game_rooms g where g.id = rid;
  if mine.user_id is null or r.id is null or r.status in ('cancelled', 'expired') or public.is_restricted(me, 'games') then return jsonb_build_object('ok', false); end if;
  select x.id, x.status into s from public.game_sessions x where x.room_id = rid order by x.started_at desc limit 1;
  return jsonb_build_object(
    'ok', true,
    'stage', case when r.status = 'in_progress' then 'playing' when r.status = 'completed' then 'over' else 'lobby' end,
    'session', case when r.status = 'waiting' then null else s.id end,
    'judged', coalesce((select g.manifest->>'voice' = 'judged' from public.games g where g.id = r.game_id), false),
    'role', mine.role,
    -- Whoever may not write in a chat may not speak either.
    'say', not public.is_restricted(me, 'chat'),
    -- Whoever is no longer in this list is asked about again at once, so somebody thrown out does not go on listening.
    'here', (select jsonb_agg(p.user_id) from public.game_room_participants p where p.room_id = rid and p.status = 'joined'),
    'blocked', coalesce((
      select jsonb_agg(p.user_id) from public.game_room_participants p
       where p.room_id = rid and p.status = 'joined' and p.user_id <> me and public.is_blocked_between(me, p.user_id)), '[]'::jsonb));
end $function$

;

create trigger room_participants_owner after insert on public.room_participants for each row execute function public._room_owner_back();

drop function if exists public.room_open(text, text, text, uuid, integer, boolean, boolean, integer, text, jsonb), public.room_password(uuid, text, uuid, integer), public.room_seats(uuid), public.room_seat(uuid, text, uuid, integer),
  public.room_set(uuid, integer, boolean, boolean, boolean, boolean), public.room_watchers(uuid), public.room_wait(uuid, boolean), public.enter_room(uuid, text, boolean), public.game_crew_post(text), public.game_crew_chat(bigint), public.game_crew_avatars(),
  public.can_use_crew_topic(text), public.wedding_watch(uuid), public.game_crew_glance(), public._wedding_in(uuid, boolean), public._crew_state(boolean), public.room_channel_role(text), public._room_shape(), public._room_password_guard(), public._club_seat(), public._room_gone(), public._watching_guard(), public._watching_chat(), public._crew_hint(),
  public._open_hosted(uuid, text, text, text, text, integer, boolean, boolean, uuid, integer, jsonb), public._enter_room(uuid, uuid, text, boolean), public._seat_greet(uuid, uuid), public._room_talkers(uuid), public._room_seats_json(uuid, uuid),
  public._seat_free(public.virtual_rooms, uuid), public._seat_mine(public.virtual_rooms, uuid, integer), public._wedding_seat(uuid, uuid), public._watching(uuid, uuid), public._room_changed(uuid);
drop table if exists public.room_waits;
drop table if exists public.game_crew_messages;
alter table public.game_crew_members drop column if exists app_at;
drop index if exists public.room_participants_seat_idx;
drop index if exists public.virtual_rooms_alone_idx;
alter table public.room_participants drop constraint if exists room_participants_left_reason_check;
alter table public.room_participants add constraint room_participants_left_reason_check check (left_reason in ('left', 'timeout', 'kicked', 'banned', 'moved', 'room_closed'));
alter table public.room_participants drop column if exists watching, drop column if exists seat, drop column if exists seat_muted, drop column if exists seat_auto, drop column if exists hand_at;
alter table public.virtual_rooms drop column if exists seats, drop column if exists seat_free, drop column if exists seats_locked, drop column if exists hush, drop column if exists watch_max, drop column if exists watch_on,
  drop column if exists watch_chat, drop column if exists paid, drop column if exists alone_at, drop column if exists rev;
alter table public.venue_doors drop column if exists room_max, drop column if exists watch_max, drop column if exists seats;
delete from public.venue_doors where venue_id = 'my-home';
delete from public.place_prices where id = 'room_password';
delete from public.chat_limits where action in ('room_seat', 'room_wait', 'crew_chat');
