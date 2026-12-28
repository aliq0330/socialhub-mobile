-- Leaving a room and closing it are two things (docs/PLACES.md 2).
--  * Whoever runs a room and was the last one in it closes it by leaving, unless coins were paid for it: that one waits for its owner. A lost line is not
--    leaving: then the room waits its three minutes as before (_reconcile_room).
--  * The app is told whether coins were paid, so that it can say what leaving does.
create or replace function public.leave_room(rid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); went boolean;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  -- a join locks the room first: nobody comes in between the look around and the closing
  perform 1 from public.virtual_rooms r where r.id = rid for update;
  update public.room_participants set left_at = now(), left_reason = 'left'
   where room_id = rid and user_id = me and left_at is null;
  went := found;
  if went and exists (select 1 from public.virtual_rooms r where r.id = rid and r.kind = 'private' and not r.paid and r.host_id = me and r.status <> 'closed')
     and not exists (select 1 from public.room_participants p where p.room_id = rid and p.left_at is null and p.last_seen_at > now() - public.room_stale_after()) then
    perform public._shut_room(rid);
    return;
  end if;
  perform public._reconcile_room(rid);
end;
$$;

create or replace function public._room_seats_json(rid uuid, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rev', r.rev, 'seats', r.seats, 'free', r.seat_free, 'locked', to_jsonb(r.seats_locked), 'hush', r.hush, 'cap', r.max_capacity, 'owner', r.owner_id, 'host', r.host_id, 'paid', r.paid,
    'watch', jsonb_build_object('on', r.watch_on, 'max', r.watch_max, 'chat', r.watch_chat),
    'inside', (select count(*) from public.room_participants p where p.room_id = rid and p.left_at is null and not p.watching),
    'watchers', (select count(*) from public.room_participants p where p.room_id = rid and p.left_at is null and p.watching),
    'ceremony', r.kind = 'wedding' and exists (select 1 from public.weddings w where w.room_id = rid and w.step not in ('gather', 'party')),
    'helpers', (select coalesce(jsonb_agg(m.user_id order by m.created_at), '[]'::jsonb) from public.room_moderators m where m.room_id = rid),
    'me', (select jsonb_build_object('watching', p.watching, 'seat', p.seat, 'muted', p.seat_muted or (p.muted_until is not null and p.muted_until > now()), 'hand', p.hand_at is not null)
             from public.room_participants p where p.room_id = rid and p.user_id = me and p.left_at is null),
    'seated', (select coalesce(jsonb_agg(public._person_json(p.user_id) || jsonb_build_object('n', p.seat, 'muted', p.seat_muted or (p.muted_until is not null and p.muted_until > now())) order by p.seat), '[]'::jsonb)
                 from public.room_participants p where p.room_id = rid and p.left_at is null and p.seat is not null),
    'hands', (select coalesce(jsonb_agg(public._person_json(p.user_id) order by p.hand_at), '[]'::jsonb) from public.room_participants p where p.room_id = rid and p.left_at is null and p.hand_at is not null))
    from public.virtual_rooms r where r.id = rid;
$$;
