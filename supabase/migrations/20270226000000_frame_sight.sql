-- A profile frame is seen wherever its owner's picture is, by strangers too, unless the owner turns that off (Settings > Privacy; owner's decision, 2026-12-28).
-- Off: only people who may see the profile see the frame, as before. Blocked people never do. Nothing else about a profile opens up.
-- Rollback: supabase/rollback/20270226000000_frame_sight.down.sql

alter table public.user_privacy_settings add column if not exists show_frame boolean not null default true;
comment on column public.user_privacy_settings.show_frame is 'Everybody sees my profile frame. False: only people who may see my profile.';
grant insert (show_frame), update (show_frame) on public.user_privacy_settings to authenticated;

create or replace function public.people_frames(people uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
begin
  return (
    select coalesce(jsonb_object_agg(e.user_id, e.item_id), '{}'::jsonb)
    from public.game_equipped_items e
    join public.game_items i on i.id = e.item_id and i.is_active and i.category_id = 'global_frame'
    left join public.user_privacy_settings s on s.user_id = e.user_id
    where e.user_id = any (people[1:200]) and e.game_id = 'global' and e.slot = 'frame'
      and (e.user_id = me
           or (coalesce(s.show_frame, true) and not public.is_blocked_between(e.user_id, me))
           or public.can_view_profile(e.user_id)));
end;
$$;
comment on function public.people_frames(uuid[]) is 'Which profile frame each of these people wears (everybody''s, unless its owner shows it only to people who may see their profile, or one of us blocked the other).';
revoke all on function public.people_frames(uuid[]) from public, anon;
grant execute on function public.people_frames(uuid[]) to authenticated;
