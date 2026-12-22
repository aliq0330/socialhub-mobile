-- Rollback of 20261225000000_canli_design.sql. Removes only what that migration added; followed hashtags and post venues are lost.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'socialhub-event-reminders';
  end if;
exception when others then
  raise warning 'could not remove the reminder job: %', sqlerrm;
end $$;
drop function if exists public.profile_stats(uuid);
drop trigger if exists room_invites_privacy on public.room_invites;
drop trigger if exists world_event_participants_privacy on public.world_event_participants;
drop function if exists public._guard_room_invite();
drop function if exists public._guard_event_invite();
drop function if exists public._may_invite(uuid, uuid);
-- The notification choice as the chat core defined it.
create or replace function public._notification_wanted(uid uuid, kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (s.notification_preferences ->> kind)::boolean from public.user_settings s where s.user_id = uid), true);
$$;
drop function if exists public.okey_leaderboard(text, text, integer);
drop function if exists public.game_match_wait();
drop function if exists public.game_room_say(uuid, text, uuid);
drop function if exists public.game_room_chat(uuid, bigint);
drop table if exists public.game_room_messages;
delete from public.chat_limits where action = 'game_chat';
drop function if exists public.event_people_meta(uuid);

drop function if exists public.community_channel_previews(uuid);
drop function if exists public.preview_group_invite(text);
drop function if exists public.friend_suggestions(integer);
drop function if exists public.mutual_friends(uuid[]);

-- The reminder writer as Phase 6 defined it.
create or replace function public.create_event_reminders()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0; r integer;
begin
  insert into public.notification_events (user_id, type, params, dedupe_key)
    select p.user_id, 'event_starting_soon',
           jsonb_build_object('event_title', e.title, 'minutes', greatest(1, ceil(extract(epoch from (e.starts_at - now())) / 60)::integer)),
           'evrem60:' || e.id::text || ':' || p.user_id::text
      from public.world_events e join public.world_event_participants p on p.event_id = e.id and p.status = 'going'
     where e.status in ('scheduled', 'preparing') and e.starts_at > now() + interval '15 minutes' and e.starts_at <= now() + interval '60 minutes'
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics r = row_count; n := n + r;
  insert into public.notification_events (user_id, type, params, dedupe_key)
    select p.user_id, 'event_starting_soon',
           jsonb_build_object('event_title', e.title, 'minutes', greatest(1, ceil(extract(epoch from (e.starts_at - now())) / 60)::integer)),
           'evrem15:' || e.id::text || ':' || p.user_id::text
      from public.world_events e join public.world_event_participants p on p.event_id = e.id and p.status = 'going'
     where e.status in ('scheduled', 'preparing') and e.starts_at > now() and e.starts_at <= now() + interval '15 minutes'
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics r = row_count; n := n + r;
  return n;
end;
$$;
drop table if exists public.event_reminders;

drop trigger if exists friendships_notify on public.friendships;
drop trigger if exists room_invites_notify on public.room_invites;
drop trigger if exists reward_profiles_level_notify on public.reward_profiles;
drop trigger if exists post_hashtags_notify on public.post_hashtags;
drop trigger if exists notification_events_targets on public.notification_events;
drop function if exists public._notify_targets();
drop function if exists public.live_venue_summary();
drop function if exists public.tag_stats(text);
drop function if exists public._notify_friendship();
drop function if exists public._notify_room_invite();
drop function if exists public._notify_level_up();
drop function if exists public._notify_tag_followers();
drop function if exists public._shown_name(uuid);
drop table if exists public.tag_follows;
drop table if exists public.venue_favorites;
drop trigger if exists virtual_rooms_code on public.virtual_rooms;
drop trigger if exists room_messages_chat_guard on public.room_messages;
drop function if exists public.room_code(uuid);
drop function if exists public.redeem_room_code(text);
drop function if exists public.venue_room_faces(text);
drop function if exists public._set_room_code();
drop function if exists public._new_room_code();
drop function if exists public._room_chat_guard();
alter table public.virtual_rooms drop column if exists code;
delete from public.chat_limits where action = 'join_code';

-- `search_users` as 20260301000000_phase3_avatar_social.sql had it.
drop function if exists public.search_users(text, integer);
create or replace function public.search_users(term text, max_results integer default 20)
returns table (user_id uuid, username text, display_name text, avatar_url text, relation text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me      uuid := (select auth.uid());
  cleaned text := lower(btrim(regexp_replace(coalesce(term, ''), '^@+', '')));
  pattern text;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if char_length(cleaned) < 2 or char_length(cleaned) > 40 then return; end if;
  -- Escape LIKE wildcards so "%" or "_" in the search are plain characters.
  pattern := replace(replace(replace(cleaned, '\', '\\'), '%', '\%'), '_', '\_');
  return query
    select p.id, p.username, p.display_name, p.avatar_url,
           case
             when f.status = 'accepted' then 'friends'
             when f.status = 'pending' and f.requester_id = me then 'outgoing'
             when f.status = 'pending' then 'incoming'
             else 'none'
           end
    from public.profiles p
    left join public.user_privacy_settings s on s.user_id = p.id
    left join public.friendships f on f.user_low = least(me, p.id) and f.user_high = greatest(me, p.id)
    where p.id <> me
      and coalesce(s.profile_visibility, 'friends') <> 'private'
      and not public.is_blocked_between(p.id, me)
      and (p.username like pattern || '%' escape '\'
           or lower(coalesce(p.display_name, '')) like '%' || pattern || '%' escape '\')
    order by (p.username = cleaned) desc, p.username
    limit greatest(1, least(coalesce(max_results, 20), 50));
end;
$$;
revoke execute on function public.search_users(text, integer) from public, anon;
grant execute on function public.search_users(text, integer) to authenticated;

drop function if exists public.set_post_venue(uuid, text);

-- `_post_json` as 20261224000000_post_staff_flag.sql had it.
create or replace function public._post_json(pid uuid, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id,
    'author', public._person_json(p.author_id),
    'body', p.body,
    'visibility', p.visibility,
    'community', case when p.community_id is not null then
        (select jsonb_build_object('id', c.id, 'name', c.name, 'slug', c.slug) from public.communities c where c.id = p.community_id) end,
    'media', coalesce((select jsonb_agg(jsonb_build_object('kind', m.kind, 'bucket', m.bucket, 'path', m.path, 'mime', m.mime,
                                                           'width', m.width, 'height', m.height, 'duration_ms', m.duration_ms) order by m.position)
                         from public.post_media m where m.post_id = p.id), '[]'::jsonb),
    'like_count', p.like_count,
    'comment_count', p.comment_count,
    'liked_by_me', exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = uid),
    'created_at', p.created_at,
    'edited_at', p.edited_at,
    'mine', p.author_id = uid,
    -- Community staff may remove a post of a lower-ranked member (the same rule `delete_post` enforces).
    'can_moderate', coalesce(p.author_id is distinct from uid and p.deleted_at is null and p.community_id is not null
                             and public._cm_can(p.community_id, uid, 'moderate_messages')
                             and public._cm_rank(p.community_id, uid) > public._cm_rank(p.community_id, p.author_id), false))
  from public.posts p where p.id = pid;
$$;

alter table public.posts drop constraint if exists posts_venue_id_ck;
alter table public.posts drop column if exists venue_id;

-- Comment photos: back to 20261223000000_social_posts.sql.
drop policy if exists "post-images_comment_insert" on storage.objects;
drop function if exists public.can_upload_comment_media(uuid);
drop function if exists public.add_comment(uuid, uuid, text, uuid, jsonb);
create or replace function public.add_comment(p_id uuid, p_post_id uuid, p_body text, p_parent_id uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me      uuid := (select auth.uid());
  txt     text := btrim(coalesce(p_body, ''));
  p       public.posts;
  ex      public.post_comments;
  parent  public.post_comments;
  answers uuid := null;
  pid     uuid := p_parent_id;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if p_id is null or p_post_id is null then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into ex from public.post_comments where id = p_id;
  if found then
    if ex.author_id is distinct from me then raise exception 'conflict' using errcode = 'P0001'; end if;
    return public._comment_json(p_id, me);
  end if;
  if txt = '' or char_length(txt) > coalesce(public._limit('post_comment_max_chars'), 1000) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = p_post_id for update;
  if not found or not public._post_visible(p, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');

  if pid is not null then
    select * into parent from public.post_comments where id = pid and post_id = p_post_id and deleted_at is null;
    if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
    answers := parent.author_id;
    if parent.parent_id is not null then   -- a reply to a reply stays in the same thread
      pid := parent.parent_id;
      select * into parent from public.post_comments where id = pid;
    end if;
  end if;

  insert into public.post_comments (id, post_id, parent_id, author_id, reply_to_user_id, body)
  values (p_id, p_post_id, pid, me, answers, txt);
  update public.posts set comment_count = comment_count + 1 where id = p_post_id;
  if pid is not null then update public.post_comments set reply_count = reply_count + 1 where id = pid; end if;

  if pid is null then
    perform public._post_notify(p.author_id, me, 'post_comment', p_post_id, p_id, 'post_comment:' || p_id::text);
  else
    perform public._post_notify(answers, me, 'comment_reply', p_post_id, p_id, 'comment_reply:' || p_id::text);
    if p.author_id is distinct from answers then
      perform public._post_notify(p.author_id, me, 'post_comment', p_post_id, p_id, 'post_comment:' || p_id::text);
    end if;
  end if;
  perform public._notify_mentions(txt, me, p_post_id, p_id);
  return public._comment_json(p_id, me);
end;
$$;
revoke execute on function public.add_comment(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.add_comment(uuid, uuid, text, uuid) to authenticated;

create or replace function public.edit_comment(p_id uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); txt text := btrim(coalesce(p_body, '')); c public.post_comments;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into c from public.post_comments where id = p_id for update;
  if not found or c.deleted_at is not null or c.author_id is distinct from me then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._assert_not_restricted('social');
  if txt = '' or char_length(txt) > coalesce(public._limit('post_comment_max_chars'), 1000) then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  if txt <> c.body then update public.post_comments set body = txt, edited_at = now() where id = p_id; end if;
  return public._comment_json(p_id, me);
end;
$$;

create or replace function public.delete_comment(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.post_comments; p public.posts; allowed boolean;
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  select * into c from public.post_comments where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into p from public.posts where id = c.post_id for update;   -- lock order everywhere: the post first, then its comments
  select * into c from public.post_comments where id = p_id for update;
  if c.deleted_at is not null then
    if c.author_id is not distinct from me then return jsonb_build_object('ok', true); end if;
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  allowed := c.author_id is not distinct from me or p.author_id = me
          or (p.community_id is not null and public._cm_can(p.community_id, me, 'moderate_messages')
              and public._cm_rank(p.community_id, me) > public._cm_rank(p.community_id, c.author_id));
  if not allowed then raise exception 'forbidden' using errcode = 'P0001'; end if;
  update public.post_comments set deleted_at = now(), body = '', removed_by = case when c.author_id is distinct from me then me end where id = p_id;
  update public.posts set comment_count = greatest(0, comment_count - 1) where id = c.post_id;
  if c.parent_id is not null then update public.post_comments set reply_count = greatest(0, reply_count - 1) where id = c.parent_id; end if;
  if c.author_id is distinct from me and c.author_id is not null and p.community_id is not null and public._cm_can(p.community_id, me, 'moderate_messages') then
    perform public._mod_action(me, c.author_id, 'community', p.community_id, 'comment_remove', null, jsonb_build_object('comment_id', p_id, 'post_id', c.post_id));
    perform public._notify(c.author_id, 'content_removed', jsonb_build_object('kind', 'comment'), 'content_removed:comment:' || p_id::text);
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public._comment_json(cid uuid, uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id,
    'post_id', c.post_id,
    'parent_id', c.parent_id,
    'author', public._person_json(c.author_id),
    'reply_to', public._person_json(c.reply_to_user_id),
    'body', case when c.deleted_at is null then c.body else '' end,
    'deleted', c.deleted_at is not null,
    'like_count', c.like_count,
    'reply_count', c.reply_count,
    'liked_by_me', exists (select 1 from public.comment_likes l where l.comment_id = c.id and l.user_id = uid),
    'created_at', c.created_at,
    'edited_at', c.edited_at,
    'mine', coalesce(c.author_id = uid, false))
  from public.post_comments c where c.id = cid;
$$;

create or replace function public._comment_snapshot(cid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('comment_id', c.id, 'post_id', c.post_id, 'parent_id', c.parent_id, 'author_id', c.author_id,
           'body', left(c.body, 1000), 'created_at', c.created_at)
  from public.post_comments c where c.id = cid;
$$;

alter table public.post_comments drop constraint if exists post_comments_image_ck;
alter table public.post_comments drop column if exists image;

-- The three privacy choices (the functions that read them are gone or restored above).
alter table public.user_privacy_settings drop constraint if exists user_privacy_settings_allow_invites_check;
alter table public.user_privacy_settings
  drop column if exists allow_invites, drop column if exists show_location, drop column if exists searchable;

alter table public.profiles drop constraint if exists profiles_city_length;
alter table public.profiles drop column if exists city;

drop function if exists public.gift_accept(uuid, uuid);
-- wallet_history as 20261218000000_economy_phase8.sql left it
create or replace function public.wallet_history(lim integer default 30, before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  n  int := greatest(1, least(coalesce(lim, 30), 100));
  rows jsonb;
  w public.wallets;
begin
  select * into w from public.wallets where user_id = me;
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'amount', t.amount, 'balance_after', t.balance_after, 'type', t.type,
                                               'game_id', t.source_game_id, 'detail', t.detail, 'created_at', t.created_at) order by t.id desc), '[]'::jsonb)
    into rows
  from (select * from public.wallet_transactions x where x.user_id = me and (before is null or x.id < before) order by x.id desc limit n) t;
  return jsonb_build_object('balance', coalesce(w.balance, 0), 'total_earned', coalesce(w.total_earned, 0), 'total_spent', coalesce(w.total_spent, 0),
                            'entries', rows,
                            'next_before', case when jsonb_array_length(rows) = n then (rows->(n - 1)->>'id')::bigint end);
end;
$$;

-- mutes as 20261219000000_trust_safety_phase9.sql left them
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.unschedule('socialhub-expired-mutes'); end if; exception when others then null; end $$;
delete from public.user_mutes where expires_at < now();
drop function if exists public.mute_person(uuid, integer);
create or replace function public.mute_person(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not_signed_in' using errcode = 'P0001'; end if;
  if target is null or target = me or not exists (select 1 from public.profiles p where p.id = target) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._check_rate('mute_person');
  insert into public.user_mutes (muter_id, muted_id) values (me, target) on conflict do nothing;
end;
$$;
revoke execute on function public.mute_person(uuid) from public, anon;
grant execute on function public.mute_person(uuid) to authenticated;
create or replace function public.list_muted_people() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public._person_json(u.muted_id) || jsonb_build_object('muted_at', u.created_at) order by u.created_at desc), '[]'::jsonb)
    from public.user_mutes u where u.muter_id = (select auth.uid());
$$;
create or replace function public.is_muted_by_me(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_mutes u where u.muter_id = (select auth.uid()) and u.muted_id = target);
$$;
alter table public.user_mutes drop column if exists expires_at;
