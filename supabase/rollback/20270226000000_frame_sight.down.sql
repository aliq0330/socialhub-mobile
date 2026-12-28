-- Undo of 20270226000000_frame_sight.sql: a frame is seen only by people who may see the profile. The choices people made are lost.
create or replace function public.people_frames(people uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
begin
  return (
    select coalesce(jsonb_object_agg(e.user_id, e.item_id), '{}'::jsonb)
    from public.game_equipped_items e
    join public.game_items i on i.id = e.item_id and i.is_active and i.category_id = 'global_frame'
    where e.user_id = any (people[1:200]) and e.game_id = 'global' and e.slot = 'frame'
      and (e.user_id = me or public.can_view_profile(e.user_id)));
end;
$$;
comment on function public.people_frames(uuid[]) is 'Which profile frame each of these people wears (only people whose profile the caller may see).';
revoke all on function public.people_frames(uuid[]) from public, anon;
grant execute on function public.people_frames(uuid[]) to authenticated;
alter table public.user_privacy_settings drop column if exists show_frame;
