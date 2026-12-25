-- Voice chat in game rooms (docs/VOICE.md). The sound goes over Cloudflare; the database only says who belongs to a room, which match is played, who may
-- not speak and who has blocked whom. The voice server asks with the person's own login, so nobody learns more than about their own room.
-- Safe to run twice. Rollback: supabase/rollback/20270210000000_voice.down.sql.

-- Games in which not everybody may hear everybody all the time (the dead, the other team, whoever knows the word). For them the games server says who may
-- talk; until it has, nobody can.
update public.games set manifest = manifest || '{"voice": "judged"}'::jsonb
 where id in ('vampire', 'sketch', 'forbidden', 'starship', 'hideseek', 'dodgeball', 'giantball', 'nightfall') and manifest->>'voice' is distinct from 'judged';

create or replace function public.voice_access(topic text) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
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
end $$;
revoke all on function public.voice_access(text) from public, anon;
grant execute on function public.voice_access(text) to authenticated;
comment on function public.voice_access(text) is 'What the voice server needs to know about the caller in one room (docs/VOICE.md).';
