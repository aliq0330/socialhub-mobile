-- Rolls back communities. DESTROYS every community, member, channel and channel message.
delete from public.conversations where type = 'channel';
drop trigger if exists messages_announcement on public.messages;
drop function if exists public._on_announcement() cascade;
drop table if exists public.community_user_invites, public.community_invites, public.channel_members, public.community_channels,
  public.community_join_requests, public.community_members, public.communities cascade;
drop function if exists
  public.create_channel(uuid, text, text, text, text, text[], text), public.update_channel(uuid, text, text, text, text[], text, boolean), public.delete_channel(uuid),
  public.reorder_channels(uuid, uuid[]), public.set_channel_member(uuid, uuid, boolean), public.list_channels(uuid),
  public.create_community(text, text, text, text, text, text, boolean),
  public.update_community(uuid, text, text, text, text, text, boolean, text, text, boolean, boolean), public.close_community(uuid),
  public.transfer_community_ownership(uuid, uuid), public.discover_communities(text, text, text, integer, integer), public.my_communities(), public.get_community(text),
  public.join_community(uuid), public.request_join(uuid, text), public.cancel_join_request(uuid), public.list_join_requests(uuid), public.review_join_request(uuid, boolean),
  public.create_community_invite(uuid, integer, integer), public.revoke_community_invite(uuid), public.list_community_invites(uuid), public.preview_community_invite(text),
  public.join_community_by_invite(text), public.invite_to_community(uuid, uuid), public.list_my_community_invites(), public.respond_community_invite(uuid, boolean),
  public.leave_community(uuid), public.list_community_members(uuid, integer, integer), public.set_community_role(uuid, uuid, text), public.kick_community_member(uuid, uuid),
  public.ban_community_member(uuid, uuid), public.unban_community_member(uuid, uuid), public.mute_community_member(uuid, uuid, integer),
  public.list_community_reports(uuid, text), public.resolve_chat_report(uuid, boolean), public._assert_can_act_on(uuid, uuid, uuid, text),
  public._community_card(public.communities, uuid), public._make_channel(uuid, text, text, text, text, text[], text, uuid), public._add_cm(uuid, uuid, uuid),
  public._slugify(text), public.can_view_community(uuid), public.is_community_member(uuid), public.can_access_channel(uuid), public._assert_cm(uuid, uuid, text), public._can_access_channel(uuid, uuid),
  public._recount_community(uuid), public._cm_rank(uuid, uuid), public._cm_can(uuid, uuid, text), public._cm_role(uuid, uuid) cascade;
-- Put the "no channels" stubs back so the shared message functions keep working.
create or replace function public._channel_can_read(cid uuid, uid uuid) returns boolean language sql stable security definer set search_path = '' as 'select false';
create or replace function public._channel_can_post(cid uuid, uid uuid) returns boolean language sql stable security definer set search_path = '' as 'select false';
create or replace function public._channel_can_moderate(cid uuid, actor uuid, sender uuid) returns boolean language sql stable security definer set search_path = '' as 'select false';
create or replace function public._channel_can_pin(cid uuid, uid uuid) returns boolean language sql stable security definer set search_path = '' as 'select false';
create or replace function public._channel_can_react(cid uuid, uid uuid) returns boolean language sql stable security definer set search_path = '' as 'select false';
