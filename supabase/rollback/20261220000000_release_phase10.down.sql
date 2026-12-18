-- Rollback of 20261220000000_release_phase10.sql. Removes the Phase 10 tables, functions, limits and indexes.
-- Analytics, error reports and deletion records are lost (they exist only for this phase). Accounts already deleted stay deleted.
-- Run BEFORE the Phase 9 rollback.

drop function if exists public.release_retention_purge();
drop function if exists public.admin_client_errors(integer, integer);
drop function if exists public.report_client_errors(uuid, text, text, text, jsonb);
drop function if exists public._scrub(text);
drop function if exists public.admin_analytics_summary(integer);
drop function if exists public.analytics_forget(uuid);
drop function if exists public.analytics_ingest(uuid, text, text, text, jsonb);
drop function if exists public._analytics_value_ok(jsonb);
drop function if exists public.account_delete_finish(uuid, boolean, integer, text);
drop function if exists public.account_delete_begin(uuid, text);

drop table if exists public.client_error_reports;
drop table if exists public.analytics_events;
drop table if exists public.analytics_schema;
drop table if exists public.account_deletions;

delete from public.chat_limits where action in ('analytics_batch', 'client_error');
delete from public.rate_events where action in ('analytics_batch', 'client_error');

drop index if exists public.channel_members_user_idx;
drop index if exists public.community_join_requests_user_idx;
drop index if exists public.community_user_invites_user_idx;
drop index if exists public.communities_owner_idx;
drop index if exists public.conversations_created_by_idx;
drop index if exists public.game_invitations_sender_idx;
drop index if exists public.message_mentions_user_idx;
drop index if exists public.message_reactions_user_idx;
drop index if exists public.messages_reply_to_idx;
drop index if exists public.messages_deleted_by_idx;
drop index if exists public.messages_pinned_by_idx;
drop index if exists public.notification_events_message_idx;
drop index if exists public.notification_events_conversation_idx;
drop index if exists public.chat_reports_message_idx;
drop index if exists public.racing_lobby_cars_user_idx;
drop index if exists public.room_bans_user_idx;
drop index if exists public.room_invites_user_idx;
drop index if exists public.room_messages_user_idx;
drop index if exists public.room_moderators_user_idx;
drop index if exists public.season_results_user_idx;
drop index if exists public.world_events_owner_idx;
drop index if exists public.game_results_room_idx;
drop index if exists public.moderation_appeals_user_idx;
drop index if exists public.moderation_actions_actor_idx;
drop index if exists public.moderation_actions_report_idx;
drop index if exists public.user_restrictions_report_idx;
