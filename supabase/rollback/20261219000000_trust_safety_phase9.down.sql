-- Rollback of 20261219000000_trust_safety_phase9.sql. Removes only what Phase 9 added: its triggers on the older tables, its functions,
-- its tables (reports, restrictions, appeals, mutes, history, audit, security events) and its limit rows. The Phase 3-8 tables and
-- functions are untouched. WARNING: this deletes all reports, restrictions and audit history; export them first if they matter.

do $$
declare t text;
begin
  foreach t in array array['messages', 'conversations', 'friendships', 'user_gifts', 'store_purchases', 'daily_login_claims', 'room_participants',
                           'virtual_rooms', 'world_events', 'communities', 'community_members', 'game_rooms', 'game_room_participants'] loop
    if to_regclass('public.' || t) is not null then execute format('drop trigger if exists %I on public.%I', t || '_p9_enforce', t); end if;
  end loop;
end $$;
drop trigger if exists profiles_p9_enforce on public.profiles;
drop trigger if exists notification_events_p9_mute on public.notification_events;
drop trigger if exists room_bans_p9_log on public.room_bans;
drop trigger if exists room_participants_p9_log on public.room_participants;
drop trigger if exists room_moderators_p9_log on public.room_moderators;
drop trigger if exists virtual_rooms_p9_log on public.virtual_rooms;
drop trigger if exists community_members_p9_log on public.community_members;
drop trigger if exists messages_p9_log on public.messages;
drop trigger if exists chat_reports_p9_mirror on public.chat_reports;

drop function if exists public.admin_run_security_scan();
drop function if exists public.admin_set_staff_role(uuid, text);
drop function if exists public.admin_list_staff();
drop function if exists public.admin_economy_adjust(uuid, integer, text, uuid);
drop function if exists public.admin_list_wallet_transactions(uuid, text, integer, bigint);
drop function if exists public.admin_economy_overview();
drop function if exists public.admin_close_community(uuid, text);
drop function if exists public.admin_community_detail(uuid);
drop function if exists public.admin_list_communities(text, integer, timestamptz);
drop function if exists public.admin_close_room(uuid, text);
drop function if exists public.admin_room_detail(uuid);
drop function if exists public.admin_list_rooms(integer, timestamptz);
drop function if exists public.admin_list_moderation_actions(uuid, text, integer, bigint);
drop function if exists public.admin_list_audit(text, uuid, integer, bigint);
drop function if exists public.admin_update_security_event(bigint, text, text);
drop function if exists public.admin_list_security_events(text, text, integer, bigint);
drop function if exists public.admin_review_appeal(uuid, boolean, text);
drop function if exists public.admin_list_appeals(text, integer, timestamptz);
drop function if exists public.admin_set_report_status(uuid, text, text);
drop function if exists public._report_transition_ok(text, text, text);
drop function if exists public.admin_add_report_note(uuid, text);
drop function if exists public.admin_assign_report(uuid, uuid);
drop function if exists public.admin_report_detail(uuid);
drop function if exists public.admin_list_reports(text, text, text, integer, timestamptz);
drop function if exists public._report_row_json(public.user_reports);
drop function if exists public.admin_revoke_restriction(uuid, text);
drop function if exists public._lift_restriction(uuid, uuid, text);
drop function if exists public.admin_restrict_user(uuid, text, integer, text, uuid);
drop function if exists public.admin_user_detail(uuid);
drop function if exists public.admin_search_users(text, text, integer, timestamptz);
drop function if exists public._user_status(uuid);
drop function if exists public.admin_dashboard();
drop function if exists public._security_scan(boolean);
drop function if exists public.trust_safety_retention_purge();
drop function if exists public.my_staff_role();
drop function if exists public.submit_appeal(uuid, text);
drop function if exists public.my_moderation_history(integer);
drop function if exists public.my_account_status();
drop function if exists public._restriction_json(public.user_restrictions, boolean);
drop function if exists public.is_muted_by_me(uuid);
drop function if exists public.list_muted_people();
drop function if exists public.unmute_person(uuid);
drop function if exists public.mute_person(uuid);
drop function if exists public.my_reports(integer, timestamptz);
drop function if exists public.submit_report(text, uuid, text, text, uuid, uuid[]);
drop function if exists public.report_reasons_for(text);
drop function if exists public.list_community_moderation(uuid, integer, bigint);
drop function if exists public.list_room_moderation(uuid, integer);
drop function if exists public.ban_user_for(uuid, uuid, integer);
drop function if exists public.transfer_room_host(uuid, uuid);
drop function if exists public._mirror_chat_report();
drop function if exists public._message_snapshot(uuid);
drop function if exists public._log_message_removal();
drop function if exists public._log_community_member();
drop function if exists public._log_room_update();
drop function if exists public._log_room_moderator();
drop function if exists public._log_room_mute();
drop function if exists public._log_room_ban();
drop function if exists public._mute_filter_notification();
drop function if exists public._enforce_profile_update();
drop function if exists public._enforce_restriction();
drop function if exists public._person_json(uuid);
drop function if exists public._notify(uuid, text, jsonb, text);
drop function if exists public._staff_gate(text);
drop function if exists public._deny(text, text);
drop function if exists public._security_event(text, text, uuid, text, text, jsonb, text);
drop function if exists public._mod_action(uuid, uuid, text, uuid, text, text, jsonb, uuid);
drop function if exists public._audit(uuid, text, text, text, jsonb);
drop function if exists public._assert_not_restricted(text);
drop function if exists public.is_restricted(uuid, text);
drop function if exists public._active_restriction(uuid, text);
drop function if exists public._staff_rank(text);
drop function if exists public._staff_role(uuid);

drop table if exists public.security_scan_state;
drop table if exists public.security_events;
drop table if exists public.admin_audit_log;
drop table if exists public.moderation_actions;
drop table if exists public.user_mutes;
drop table if exists public.moderation_appeals;
drop table if exists public.user_restrictions;
drop table if exists public.report_notes;
drop table if exists public.report_evidence;
drop table if exists public.user_reports;
drop table if exists public.report_reasons;
drop table if exists public.platform_staff;
drop function if exists public._immutable_row();

delete from public.chat_limits where action in ('friend_request', 'room_create', 'room_join', 'event_create', 'appeal', 'username_change', 'mute_person',
  'staff_action', 'sec_reports_by_user', 'sec_reports_against', 'sec_gift_burst', 'sec_message_burst', 'sec_sessions', 'mod_max_minutes', 'admin_adjust_max');
