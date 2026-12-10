-- Rollback of 20260801000000_events_phase6.sql. Restores the Phase 4 event functions and constraints and removes the Phase 6 columns.
-- Data note: events in the new states are moved to the nearest Phase 4 state first; join requests, waitlisted, removed and left rows are
-- deleted or mapped (the Phase 4 table only knows going / invited / declined). Category, rules, tags, cover and community links are lost.
-- Notification rows already written stay (harmless: unknown types are ignored by the app).

begin;

drop function if exists public.create_event_reminders();
drop function if exists public.list_event_participants(uuid, integer, integer);
drop function if exists public.discover_events(text, text, text, integer, uuid);
drop function if exists public.set_event_status(uuid, text);
drop function if exists public.set_event_role(uuid, uuid, text);
drop function if exists public.remove_event_participant(uuid, uuid, boolean);
drop function if exists public.cancel_event_invitation(uuid, uuid);
drop function if exists public.respond_event_request(uuid, uuid, boolean);
drop function if exists public.respond_event_invitation(uuid, boolean);
drop function if exists public.leave_event(uuid);
drop function if exists public.join_event(uuid);
drop function if exists public.update_event(uuid, jsonb);
drop function if exists public.create_event(text, text, text, text, timestamptz, timestamptz, integer, text, text, text, text, text[], text, uuid, text, boolean);

drop trigger if exists world_event_participants_sync_going on public.world_event_participants;
drop function if exists public._event_sync_going();

update public.world_events set status = case status
  when 'draft' then 'cancelled' when 'preparing' then 'scheduled' when 'paused' then 'live' when 'ending' then 'live' else status end;
update public.world_events set access = 'invite' where access = 'community';
delete from public.world_event_participants where status in ('requested', 'waitlisted', 'removed', 'blocked');
update public.world_event_participants set status = 'declined' where status = 'left';

alter table public.world_events drop constraint if exists world_events_status_check;
alter table public.world_events add constraint world_events_status_check check (status in ('scheduled', 'live', 'ended', 'cancelled'));
alter table public.world_events drop constraint if exists world_events_access_check;
alter table public.world_events add constraint world_events_access_check check (access in ('public', 'friends', 'invite'));
alter table public.world_event_participants drop constraint if exists world_event_participants_status_check;
alter table public.world_event_participants add constraint world_event_participants_status_check check (status in ('going', 'invited', 'declined'));

alter table public.world_events
  drop constraint if exists world_events_category_check, drop constraint if exists world_events_timezone_check,
  drop constraint if exists world_events_rules_check, drop constraint if exists world_events_tags_check,
  drop constraint if exists world_events_cover_check, drop constraint if exists world_events_join_mode_check,
  drop constraint if exists world_events_community_access_check;
alter table public.world_event_participants drop constraint if exists world_event_participants_role_check;
drop index if exists public.world_events_category_idx;
drop index if exists public.world_events_community_idx;
drop index if exists public.world_event_participants_user_idx;
drop index if exists public.world_event_participants_wait_idx;
alter table public.world_events
  drop column if exists category, drop column if exists timezone, drop column if exists community_id, drop column if exists rules,
  drop column if exists tags, drop column if exists cover_image, drop column if exists join_mode, drop column if exists going_count,
  drop column if exists updated_at;
alter table public.world_event_participants drop column if exists role, drop column if exists invited_by, drop column if exists updated_at;

drop function if exists public._event_promote(uuid);
drop function if exists public._event_notify(uuid, text, jsonb, text, uuid);
drop function if exists public._event_name(uuid);
drop function if exists public._event_transition_ok(text, text);
drop function if exists public._event_staff(uuid, uuid);

-- Phase 4 versions of the functions this migration replaced.
create or replace function public.can_see_event(eid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.world_events e
    where e.id = eid and e.status <> 'cancelled'
      and (
        e.owner_id = (select auth.uid())
        or exists (select 1 from public.world_event_participants p where p.event_id = e.id and p.user_id = (select auth.uid()))
        or (not public.is_blocked_between((select auth.uid()), e.owner_id)
            and (e.access = 'public' or (e.access = 'friends' and public.are_friends(e.owner_id, (select auth.uid())))))
      )
  );
$$;

create or replace function public.create_event(
  event_title text, event_description text, kind text, venue text,
  start_time timestamptz, end_time timestamptz, max_people integer default 50, access_mode text default 'public'
)
returns public.world_events language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if event_title is null or char_length(btrim(event_title)) not between 1 and 80 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if coalesce(char_length(event_description), 0) > 500 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if kind not in ('wedding', 'concert', 'party', 'movie', 'court', 'tournament', 'community', 'private') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if venue is null or venue !~ '^[a-z0-9][a-z0-9-]{1,63}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if access_mode not in ('public', 'friends', 'invite') then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if max_people not between 2 and 200 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if start_time is null or end_time is null or end_time <= start_time or end_time > start_time + interval '12 hours'
     or start_time < now() - interval '5 minutes' or start_time > now() + interval '1 year' then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if (select count(*) from public.world_events x where x.owner_id = me and x.status in ('scheduled', 'live')) >= 10 then
    raise exception 'too_many_events' using errcode = 'P0001';
  end if;
  insert into public.world_events (owner_id, title, description, event_type, venue_id, starts_at, ends_at, max_participants, access)
  values (me, btrim(event_title), coalesce(event_description, ''), kind, venue, start_time, end_time, max_people, access_mode)
  returning * into e;
  insert into public.world_event_participants (event_id, user_id, status) values (e.id, me, 'going');
  return e;
end;
$$;

create or replace function public.rsvp_event(eid uuid, going boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  mine public.world_event_participants;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  if not found or e.status not in ('scheduled', 'live') or not public.can_see_event(eid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into mine from public.world_event_participants where event_id = eid and user_id = me;
  if not going then
    if e.owner_id = me then raise exception 'forbidden' using errcode = 'P0001'; end if;
    update public.world_event_participants set status = 'declined' where event_id = eid and user_id = me;
    return 'declined';
  end if;
  if e.access = 'invite' and e.owner_id <> me and coalesce(mine.status, '') not in ('invited', 'going') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if coalesce(mine.status, '') <> 'going'
     and (select count(*) from public.world_event_participants x where x.event_id = eid and x.status = 'going') >= e.max_participants then
    raise exception 'event_full' using errcode = 'P0001';
  end if;
  insert into public.world_event_participants (event_id, user_id, status) values (eid, me, 'going')
  on conflict (event_id, user_id) do update set status = 'going';
  if e.room_id is not null then
    insert into public.room_invites (room_id, user_id, invited_by) values (e.room_id, me, e.owner_id) on conflict do nothing;
  end if;
  return 'going';
end;
$$;

create or replace function public.invite_to_event(eid uuid, target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid and owner_id = me and status in ('scheduled', 'live');
  if not found then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if target = me or public.is_blocked_between(me, target) or not exists (select 1 from public.profiles where id = target) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  insert into public.world_event_participants (event_id, user_id, status) values (eid, target, 'invited') on conflict do nothing;
  if e.room_id is not null then
    insert into public.room_invites (room_id, user_id, invited_by) values (e.room_id, target, me) on conflict do nothing;
  end if;
end;
$$;

create or replace function public.start_event(eid uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
  rid uuid;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid for update;
  if not found or e.owner_id <> me then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if e.status in ('ended', 'cancelled') then raise exception 'not_found' using errcode = 'P0001'; end if;
  if e.status = 'scheduled' and now() < e.starts_at - interval '15 minutes' then raise exception 'too_early' using errcode = 'P0001'; end if;

  if e.room_id is not null and exists (select 1 from public.virtual_rooms r where r.id = e.room_id and r.status <> 'closed') then
    return public._join_room(me, e.room_id, null);
  end if;

  insert into public.virtual_rooms (venue_id, name, host_id, max_capacity, access, event_id)
  values (e.venue_id, left(e.title, 60), me, e.max_participants,
          case e.access when 'public' then 'public' when 'friends' then 'friends' else 'invite' end, e.id)
  returning id into rid;
  update public.world_events set status = 'live', room_id = rid where id = eid;
  insert into public.room_invites (room_id, user_id, invited_by)
    select rid, p.user_id, me from public.world_event_participants p where p.event_id = eid and p.status in ('going', 'invited')
  on conflict do nothing;
  return public._join_room(me, rid, null);
end;
$$;

create or replace function public.end_event(eid uuid, cancel boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.world_events;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into e from public.world_events where id = eid and owner_id = me for update;
  if not found then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if e.room_id is not null then
    update public.room_participants set left_at = now(), left_reason = 'room_closed' where room_id = e.room_id and left_at is null;
    update public.virtual_rooms set status = 'closed', closed_at = now(), updated_at = now() where id = e.room_id and status <> 'closed';
  end if;
  update public.world_events set status = case when cancel and status = 'scheduled' then 'cancelled' else 'ended' end where id = eid;
end;
$$;

revoke execute on function public.create_event(text, text, text, text, timestamptz, timestamptz, integer, text),
  public.rsvp_event(uuid, boolean), public.invite_to_event(uuid, uuid), public.start_event(uuid), public.end_event(uuid, boolean) from public, anon;
grant execute on function public.create_event(text, text, text, text, timestamptz, timestamptz, integer, text),
  public.rsvp_event(uuid, boolean), public.invite_to_event(uuid, uuid), public.start_event(uuid), public.end_event(uuid, boolean) to authenticated;
revoke execute on function public.can_see_event(uuid) from public, anon;
grant execute on function public.can_see_event(uuid) to authenticated;

commit;
