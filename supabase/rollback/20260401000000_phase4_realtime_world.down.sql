-- Rolls back Phase 4. DESTROYS all rooms, messages, events and participants.
do $$ begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists room_channel_receive on realtime.messages';
    execute 'drop policy if exists room_channel_send on realtime.messages';
  end if;
end $$;
drop function if exists public.list_events(boolean), public.end_event(uuid, boolean), public.enter_event(uuid), public.start_event(uuid),
  public.invite_to_event(uuid, uuid), public.rsvp_event(uuid, boolean),
  public.create_event(text, text, text, text, timestamptz, timestamptz, integer, text),
  public.delete_message(bigint), public.post_message(uuid, text), public.invite_to_room(uuid, uuid),
  public.set_moderator(uuid, uuid, boolean), public.mute_user(uuid, uuid, integer), public.unban_user(uuid, uuid),
  public.ban_user(uuid, uuid), public.kick_user(uuid, uuid), public._assert_can_moderate(uuid, uuid, uuid),
  public.close_room(uuid), public.update_room(uuid, text, integer, text, text, text), public.list_room_avatars(uuid),
  public.list_room_participants(uuid), public.list_rooms(text), public.heartbeat_room(uuid, uuid), public.leave_room(uuid),
  public.quick_join(text, integer, text), public.join_room(uuid, text),
  public.create_room(text, text, integer, text, text, jsonb), public._join_room(uuid, uuid, text),
  public._room_state(uuid, uuid), public._reconcile_room(uuid) cascade;
drop table if exists public.world_event_participants, public.room_messages, public.room_invites, public.room_bans,
  public.room_moderators, public.room_participants cascade;
alter table if exists public.world_events drop constraint if exists world_events_room_fk;
drop table if exists public.virtual_rooms, public.world_events cascade;
drop function if exists public.can_see_event(uuid), public.can_use_room_channel(text), public.can_see_room(uuid),
  public.is_invited(uuid, uuid), public.is_room_staff(uuid, uuid), public.in_room(uuid, uuid), public.room_stale_after() cascade;
