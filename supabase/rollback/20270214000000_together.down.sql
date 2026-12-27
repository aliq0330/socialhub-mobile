-- Rollback of 20270214000000_together.sql: the page of shared matches and the bond points are gone; no result is touched.
-- conversation_overview goes back to comparing ranks (as in 20270127000000_chat_together.sql).
create or replace function public.conversation_overview(cid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := (select auth.uid());
  other uuid;
  res   jsonb;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  select jsonb_build_object(
      'messages', count(*) filter (where m.type <> 'system'),
      'media', count(*) filter (where m.type in ('image', 'video')),
      'files', count(*) filter (where m.type in ('file', 'audio')),
      'first_at', min(m.created_at) filter (where m.type <> 'system'))
    into res from public.messages m where m.conversation_id = cid and m.deleted_at is null;

  select c.user_id into other from public.conversation_members c join public.conversations v on v.id = c.conversation_id
   where c.conversation_id = cid and v.type = 'direct' and c.user_id <> me limit 1;
  -- Only what both of us were part of, and nothing once one of us blocked the other.
  if other is not null and not public.is_blocked_between(me, other) then
    res := res
      || jsonb_build_object('friends_since', (select f.responded_at from public.friendships f
           where f.user_low = least(me, other) and f.user_high = greatest(me, other) and f.status = 'accepted'))
      || (select jsonb_build_object('games', count(*), 'ahead_me', count(*) filter (where a.rank < b.rank), 'ahead_other', count(*) filter (where b.rank < a.rank))
            from public.game_results a join public.game_results b on b.session_id = a.session_id and b.user_id = other where a.user_id = me);
  end if;
  return res;
end;
$$;
drop function if exists public.together_after(uuid);
drop function if exists public.together_matches(uuid, integer, integer);
drop function if exists public.together_summary(uuid);
drop function if exists public._bond_matches(uuid, uuid);
drop function if exists public._game_versus(text, integer, text, integer);
