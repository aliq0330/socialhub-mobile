-- Undoes 20270309000000_chat_games.sql. Running chat games are lost and their messages stay as text ("🎮 Mini Golf"); finished ones keep their
-- results, coins and XP in the ordinary tables, and gifts stay gifts. Air hockey's chip tables open again.
do $$ begin
  perform cron.unschedule('socialhub-chat-games');
exception when others then null;
end $$;
drop trigger if exists game_rooms_chat_live on public.game_rooms;
drop trigger if exists user_gifts_chat_seen on public.user_gifts;
drop function if exists public.chat_gift_state(uuid);
drop function if exists public.chat_gift_send(uuid, uuid, text, uuid, text, text);
drop function if exists public._chat_gift_seen();
drop function if exists public._chat_live_over();
drop function if exists public.chat_judge_commit(uuid, uuid, integer, uuid, jsonb, jsonb, jsonb, bigint);
drop function if exists public.chat_judge_open(uuid, uuid, uuid, integer);
drop function if exists public.chat_game_tape(uuid, uuid);
drop function if exists public.chat_game_nudge(uuid);
drop function if exists public.chat_game_resign(uuid);
drop function if exists public.chat_game_join(uuid);
drop function if exists public.chat_game_create(uuid, text, text, uuid);
drop function if exists public.chat_game_board(uuid);
drop function if exists public.chat_game_picture(uuid);
drop function if exists public.chat_game_state(uuid);
drop function if exists public.chat_game_sweep();
drop table if exists public.chat_game_plays;
drop table if exists public.chat_games cascade; -- its row type is an argument of the helpers, which go with it
drop table if exists public.chat_game_kinds;
drop function if exists public._chat_game_record(uuid, uuid);
drop function if exists public._chat_game_expire(uuid);
drop function if exists public._chat_game_settle_solo(uuid, text);
drop function if exists public._chat_game_void(uuid, text);
drop function if exists public._chat_game_finish(uuid, text, uuid[]);
drop function if exists public._card_moved(uuid, text);
delete from public.notification_events where type in ('chat_game_turn', 'chat_game_nudge', 'chat_game_over');
delete from public.chat_limits where action in ('chat_game_create', 'chat_game_act', 'chat_game_paid');
update public.chip_games set is_active = true where game_id = 'hockey';
update public.chip_tables set is_active = true where game_id = 'hockey';

create or replace function public._notification_kind(typ text) returns text
language sql immutable set search_path = '' as $$
  -- the key in user_settings.notification_preferences; '' = only the master switch decides; null = always delivered (it is about the account itself)
  select case
    when typ in ('account_restricted', 'restriction_lifted', 'content_removed', 'report_update', 'appeal_decided') then null
    when typ in ('post_like', 'comment_like', 'post_comment', 'comment_reply', 'followed_tag_post') then 'posts'
    when typ in ('mention', 'post_mention') then 'mentions'
    when typ in ('game_invite', 'crew_invite') then 'game_invites'
    when typ in ('gift_received', 'level_up') then 'rewards'
    when typ in ('community_announcement', 'community_invite', 'community_join_request') then 'communities'
    when typ = 'event_starting_soon' then 'event_reminders'
    when typ = 'friend_request_received' then 'friend_requests'
    else ''
  end;
$$;
