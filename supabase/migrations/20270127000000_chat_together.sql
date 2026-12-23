-- What two people (or a group) share, on one page; and everybody's own look of a chat (docs/CHAT-ARCHITECTURE.md, "Info page and chat look").
--  * conversation_user_state.look: the ground and pattern I gave this chat. Mine only: nobody else sees it or is told.
--  * list_shared: photos and videos, web addresses, or files and voice messages of a conversation, newest first, in pages.
--  * conversation_overview: how much was written and shared, since when we are friends, and the games we finished together.
-- Rollback: supabase/rollback/20270127000000_chat_together.down.sql

alter table public.conversation_user_state add column if not exists look text;
alter table public.conversation_user_state drop constraint if exists conversation_user_state_look_check;
-- "<ground>.<pattern>". The names live in the app (chat/domain/chatLook.ts): an app that does not know one shows its default.
alter table public.conversation_user_state add constraint conversation_user_state_look_check check (look is null or look ~ '^[a-z]{1,16}\.[a-z]{1,16}$');
comment on column public.conversation_user_state.look is 'The ground and pattern this person chose for this chat, "<ground>.<pattern>"; null = the app''s default. Only this person sees it.';

create index if not exists messages_shared_media_idx on public.messages (conversation_id, seq desc) where deleted_at is null and type in ('image', 'video');
create index if not exists messages_shared_files_idx on public.messages (conversation_id, seq desc) where deleted_at is null and type in ('file', 'audio');
create index if not exists messages_shared_links_idx on public.messages (conversation_id, seq desc) where deleted_at is null and type = 'text' and content ~* 'https?://';

create or replace function public.set_chat_look(cid uuid, new_look text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  if new_look is not null and new_look !~ '^[a-z]{1,16}\.[a-z]{1,16}$' then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  perform public._ensure_state(cid, me);
  update public.conversation_user_state set look = new_look, updated_at = now() where conversation_id = cid and user_id = me;
end;
$$;

create or replace function public.list_shared(cid uuid, kind text, before_seq bigint default null, lim integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  n  integer := greatest(1, least(coalesce(lim, 30), 60));
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if not public._can_read(cid, me) then raise exception 'not_member' using errcode = 'P0001'; end if;
  -- One branch per kind, so that each uses its own index.
  if kind = 'media' then
    return coalesce((select jsonb_agg(public._message_json(x.m) order by (x.m).seq desc) from (select m from public.messages m
      where m.conversation_id = cid and m.deleted_at is null and m.type in ('image', 'video') and (before_seq is null or m.seq < before_seq) order by m.seq desc limit n) x), '[]'::jsonb);
  elsif kind = 'files' then
    return coalesce((select jsonb_agg(public._message_json(x.m) order by (x.m).seq desc) from (select m from public.messages m
      where m.conversation_id = cid and m.deleted_at is null and m.type in ('file', 'audio') and (before_seq is null or m.seq < before_seq) order by m.seq desc limit n) x), '[]'::jsonb);
  elsif kind = 'links' then
    return coalesce((select jsonb_agg(public._message_json(x.m) order by (x.m).seq desc) from (select m from public.messages m
      where m.conversation_id = cid and m.deleted_at is null and m.type = 'text' and m.content ~* 'https?://' and (before_seq is null or m.seq < before_seq) order by m.seq desc limit n) x), '[]'::jsonb);
  end if;
  raise exception 'invalid_input' using errcode = 'P0001';
end;
$$;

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

revoke execute on function public.set_chat_look(uuid, text), public.list_shared(uuid, text, bigint, integer), public.conversation_overview(uuid) from public, anon;
grant execute on function public.set_chat_look(uuid, text), public.list_shared(uuid, text, bigint, integer), public.conversation_overview(uuid) to authenticated;
