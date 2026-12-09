-- Rolls back chat core. DESTROYS every conversation, message, attachment record, reaction, receipt pointer, report, invite and notification event.
-- Run 20260603 (storage) and 20260602 (communities) rollbacks FIRST. Uploaded files in the chat-* buckets must be deleted through the Storage API.
do $$ begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists chat_topic_receive on realtime.messages';
    execute 'drop policy if exists chat_topic_send on realtime.messages';
  end if;
end $$;
drop trigger if exists messages_after_insert on public.messages;
drop table if exists public.push_tokens, public.notification_events, public.group_invites, public.chat_reports, public.message_mentions,
  public.message_reactions, public.message_attachments, public.messages, public.conversation_user_state, public.conversation_members,
  public.conversations, public.chat_role_permissions, public.rate_events, public.chat_limits cascade;
drop function if exists
  public.start_direct_conversation(uuid), public.create_group(text, text, uuid[], integer), public.add_group_members(uuid, uuid[]),
  public.remove_group_member(uuid, uuid), public.leave_group(uuid), public.set_group_role(uuid, uuid, text), public.transfer_group_ownership(uuid, uuid),
  public.update_group(uuid, text, text, text, boolean), public.close_group(uuid), public.mute_group_member(uuid, uuid, integer),
  public.create_group_invite(uuid, integer, integer), public.revoke_group_invite(uuid), public.list_group_invites(uuid), public.join_group_by_invite(text),
  public.send_message(uuid, text, text, uuid, uuid, jsonb, uuid[], jsonb), public.edit_message(uuid, text), public.delete_chat_message(uuid),
  public.toggle_reaction(uuid, text), public.list_reactors(uuid, text), public.pin_message(uuid, boolean), public.list_messages(uuid, bigint, bigint, integer),
  public.list_pinned_messages(uuid), public.search_messages(uuid, text, uuid, timestamptz, timestamptz, boolean, bigint, integer),
  public.list_media(uuid, text, bigint, integer), public.mark_delivered(uuid, bigint), public.mark_read(uuid, bigint), public.get_receipts(uuid),
  public.set_conversation_state(uuid, boolean, boolean, boolean), public.list_conversations(text, boolean), public.get_conversation(uuid),
  public.report_message(uuid, text, text), public.list_notifications(boolean, integer), public.mark_notifications_read(uuid[]),
  public.register_push_token(text, text), public.unregister_push_token(text), public.can_read_conversation(uuid), public.can_post_conversation(uuid),
  public.can_use_chat_topic(text), public._on_message_insert(), public._notification_wanted(uuid, text), public._emit(text, text, jsonb),
  public._message_json(public.messages), public._reactions_json(uuid, uuid), public._mime_ok(text, text), public._reaction_allowed(text),
  public._can_react(uuid, uuid), public._can_pin(uuid, uuid), public._can_moderate_message(uuid, uuid, uuid), public._can_post(uuid, uuid),
  public._can_read(uuid, uuid), public._other_member(uuid, uuid), public._member_role(uuid, uuid), public._channel_can_react(uuid, uuid),
  public._channel_can_pin(uuid, uuid), public._channel_can_moderate(uuid, uuid, uuid), public._channel_can_post(uuid, uuid), public._channel_can_read(uuid, uuid),
  public._assert_group(uuid, uuid, text), public._can_add_to_group(uuid, uuid), public._system_message(uuid, uuid, text, jsonb), public._ensure_state(uuid, uuid),
  public._new_token(), public._hash_token(text), public._role_can(text, text, text), public._role_rank(text), public.try_uuid(text), public._check_rate(text), public._limit(text)
  cascade;
alter table public.user_privacy_settings drop column if exists show_read_receipts;
