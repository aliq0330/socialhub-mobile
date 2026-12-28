-- Undo of 20270227000000_profile_pairs.sql: nobody stands on a profile with somebody else any more. The pairs and open requests are lost.
drop trigger if exists friendships_pair on public.friendships;
drop trigger if exists couples_pair on public.couples;
drop function if exists public.pair_of(uuid), public.pair_may(uuid), public.pair_home(), public.pair_friends(), public.pair_ask(uuid, uuid), public.pair_answer(uuid, boolean), public.pair_end(),
  public._pair_unfriended(), public._pair_parted(), public._pair_drop(uuid, uuid), public._pair_refusal(uuid, uuid), public._pair_other(uuid), public._pair_kind(uuid, uuid);
drop table if exists public.profile_pair_asks, public.profile_pairs;
delete from public.notification_events where type in ('pair_ask', 'pair_accepted');
delete from public.chat_limits where action in ('pair_ask', 'pair_action');
