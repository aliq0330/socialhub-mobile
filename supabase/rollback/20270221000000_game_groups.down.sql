-- Rollback of 20270221000000_game_groups.sql. Groups are only a meeting place: no match, result or coin hangs on them.
drop trigger if exists game_sessions_a_sides on public.game_sessions;
drop function if exists
  public.game_crew_state(), public.game_crew_create(), public.game_crew_invite(uuid), public.game_crew_respond(uuid, boolean), public.game_crew_join(text), public.game_crew_leave(),
  public.game_crew_remove(uuid), public.game_crew_set(text, boolean, boolean), public.game_crew_say(boolean, text), public.game_crew_go(), public.game_crew_stop(), public.game_crew_answer(boolean),
  public._game_sides_plan(), public._crew_mine(uuid), public._crew_out(uuid, uuid), public._crew_in(uuid, uuid), public._crew_stop(uuid),
  public._crew_play(text, uuid, uuid[], uuid[], int[], uuid[]), public._crew_tell(uuid[], uuid, text), public._crew_singles(text, uuid[], int), public._crew_match(text, uuid), public._crew_people(uuid);
do $$ begin
  if to_regclass('public.game_crews') is not null then drop function if exists public._crew_json(public.game_crews, uuid); end if;
end $$;
drop table if exists public.game_crew_invites, public.game_crew_members, public.game_crews;
alter table public.game_rooms drop column if exists sides;
alter table public.game_room_participants drop column if exists team;
update public.games set manifest = manifest - 'crew' where manifest ? 'crew';
delete from public.chat_limits where action in ('game_crew', 'game_crew_act');

CREATE OR REPLACE FUNCTION public._notification_kind(typ text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  -- the key in user_settings.notification_preferences; '' = only the master switch decides; null = always delivered (it is about the account itself)
  select case
    when typ in ('account_restricted', 'restriction_lifted', 'content_removed', 'report_update', 'appeal_decided') then null
    when typ in ('post_like', 'comment_like', 'post_comment', 'comment_reply', 'followed_tag_post') then 'posts'
    when typ in ('mention', 'post_mention') then 'mentions'
    when typ = 'game_invite' then 'game_invites'
    when typ in ('gift_received', 'level_up') then 'rewards'
    when typ in ('community_announcement', 'community_invite', 'community_join_request') then 'communities'
    when typ = 'event_starting_soon' then 'event_reminders'
    when typ = 'friend_request_received' then 'friend_requests'
    else ''
  end;
$function$
;

CREATE OR REPLACE FUNCTION public._game_try_match(qid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q      public.game_matchmaking_queue;
  g      public.games;
  want   int;
  others uuid[];
  rid    uuid;
  host   uuid;
  r      public.game_rooms;
  seats  int;
begin
  select * into q from public.game_matchmaking_queue where id = qid;
  if not found or q.status <> 'waiting' then return q.room_id; end if;
  perform pg_advisory_xact_lock(hashtext('game_match:' || q.game_id));
  select * into q from public.game_matchmaking_queue where id = qid;
  if q.status <> 'waiting' then return q.room_id; end if;
  select * into g from public.games where id = q.game_id;
  -- A chip table is only for people who can pay its entry; some games need every chair (public.chip_games).
  seats := case when q.stake > 0 then (select c.seats from public.chip_games c where c.game_id = q.game_id) end;
  if q.stake > 0 and public._chips_refusal(q.user_id, q.game_id, q.stake) is not null then
    update public.game_matchmaking_queue set status = 'cancelled' where id = q.id;
    return null;
  end if;
  -- 1) An open quick-match room of this game with a free seat.
  for r in select * from public.game_rooms x
           where x.game_id = q.game_id and x.status = 'waiting' and x.visibility = 'public' and x.source = 'matchmaking' and x.stake = q.stake and x.settings @> q.wish
             -- at a chip table people of about the same strength meet; the longer the wait, the wider the search
             and (q.stake = 0 or abs(public._game_skill(x.host_id, x.game_id) - q.skill) <= public._game_tolerance(extract(epoch from now() - least(q.queued_at, x.created_at))))
             and x.created_at > now() - interval '10 minutes' and not public.is_blocked_between(x.host_id, q.user_id)
             and (select count(*) from public.game_room_participants p where p.room_id = x.id and p.status = 'joined' and p.role = 'player') < x.max_players
             and not exists (select 1 from public.game_room_participants p where p.room_id = x.id and p.user_id = q.user_id and p.status = 'kicked')
           order by x.created_at limit 1 loop
    begin
      perform public._game_join(r.id, q.user_id, false, false);
      update public.game_room_participants set is_ready = true where room_id = r.id and user_id = q.user_id;
      update public.game_matchmaking_queue set status = 'matched', room_id = r.id, matched_at = now() where id = q.id;
      perform public._game_emit(r.id, 'lobby');
      return r.id;
    exception when sqlstate 'P0001' then
      null; -- could not join that one: try building a new room instead
    end;
  end loop;
  -- 2) Enough compatible people waiting: build a room for them.
  want := least(g.max_players, 4);
  select coalesce(array_agg(x.user_id order by x.queued_at), '{}'::uuid[]) into others from (
    select w.user_id, w.queued_at from public.game_matchmaking_queue w
    where w.game_id = q.game_id and w.status = 'waiting' and w.id <> q.id and w.stake = q.stake and w.wish = q.wish
      and (q.stake = 0 or public._chips_refusal(w.user_id, w.game_id, w.stake) is null)
      and abs(w.skill - q.skill) <= public._game_tolerance(extract(epoch from now() - least(w.queued_at, q.queued_at)))
      and not public.is_blocked_between(w.user_id, q.user_id)
    order by w.queued_at limit want - 1) x;
  if cardinality(others) + 1 < greatest(2, g.min_players) then return null; end if;
  host := others[1];
  insert into public.game_rooms (game_id, host_id, name, visibility, code, min_players, max_players, settings, source, stake)
  values (g.id, host, 'Quick match', 'public', public._game_code(), coalesce(seats, greatest(2, g.min_players)), coalesce(seats, g.max_players),
          public._game_settings(g.id, q.wish), 'matchmaking', q.stake)
  returning id into rid;
  insert into public.game_room_participants (room_id, user_id, role, is_ready)
  select rid, u, 'player', true from unnest(others || q.user_id) u;
  update public.game_matchmaking_queue set status = 'matched', room_id = rid, matched_at = now()
   where status = 'waiting' and game_id = q.game_id and user_id = any (others || q.user_id);
  perform public._emit('inbox:' || u::text, 'game_matched', jsonb_build_object('room_id', rid)) from unnest(others || q.user_id) u;
  return rid;
end;
$function$
;

