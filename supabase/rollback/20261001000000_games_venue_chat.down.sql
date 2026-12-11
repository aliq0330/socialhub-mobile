-- Rollback of 20261001000000_games_venue_chat.sql. Run only with the owner's approval; production has no staging copy.
-- Keeps every game and every message: shared game invites become plain text messages (their content is the room name),
-- venue links of game rooms are dropped with the column.
drop function if exists public.game_join_from_chat(uuid);
drop function if exists public.game_chat_invite(uuid);
drop function if exists public._game_chat_invite(uuid, uuid);
drop function if exists public.game_share_to_chat(uuid, uuid, uuid);
drop function if exists public.game_join_venue_room(uuid, boolean);
drop function if exists public.game_venue_rooms(uuid);
drop function if exists public.game_create_venue_room(uuid, text, text, text, integer, jsonb);
drop function if exists public._game_venue_check(uuid, uuid);

-- _game_room_json as in 20260901000000_games_phase7.sql (without venue_room_id).
create or replace function public._game_room_json(r public.game_rooms, viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'game_id', r.game_id, 'name', r.name, 'visibility', r.visibility, 'status', r.status,
    'host', public._game_profile(r.host_id), 'host_id', r.host_id,
    'min_players', r.min_players, 'max_players', r.max_players, 'allow_spectators', r.allow_spectators,
    'settings', r.settings, 'source', r.source, 'created_at', r.created_at,
    'players', (select count(*) from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player'),
    -- The code is a join secret: only for people already in the room.
    'code', case when exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = viewer and p.status = 'joined') then r.code end
  );
$$;

drop index if exists public.messages_game_invite_room_idx;
alter table public.messages drop constraint if exists messages_game_invite_has_room;
update public.messages set type = 'text' where type = 'game_invite';
update public.conversations set last_message_type = 'text' where last_message_type = 'game_invite';
alter table public.messages drop constraint if exists messages_type_check;
alter table public.messages add constraint messages_type_check check (type in ('text', 'image', 'video', 'audio', 'file', 'system'));

delete from public.chat_limits where action in ('game_venue_tables', 'game_chat_share');
drop index if exists public.game_rooms_venue_idx;
alter table public.game_rooms drop column if exists venue_room_id;
