-- Profile frames everybody can see, three new frames and two new gifts (docs/PHASE-8-ECONOMY.md, "Frames and gifts with pictures").
-- Nothing here changes a price, a rule or a balance that already exists. Safe to run twice.
-- Rollback: supabase/rollback/20270102000000_frames_and_gifts.down.sql.

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('global_frame_flower', 'global', 'global_frame', 'rare', 'socialhub_global', '{profile}', 'deny', 0, '{"colour":"#FF6BC1"}', 12),
  ('global_frame_ice', 'global', 'global_frame', 'rare', 'socialhub_global', '{profile}', 'deny', 0, '{"colour":"#7FE3FF"}', 14),
  ('global_frame_flame', 'global', 'global_frame', 'epic', 'socialhub_global', '{profile}', 'deny', 0, '{"colour":"#FF5A1F"}', 16)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, price_coins, min_level) values
  ('global_frame_flower', 'coin', 450, 1),
  ('global_frame_ice', 'coin', 450, 1),
  ('global_frame_flame', 'coin', 600, 5)
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('global_frame_flower', false, 12), ('global_frame_ice', false, 14), ('global_frame_flame', true, 16)
on conflict (item_id) do update set is_active = true;

insert into public.gift_catalog (id, price_coins, animation, rarity, sort_order) values
  ('gift_cake', 80, 'sparkle', 'rare', 35), ('gift_rocket', 500, 'fly', 'legendary', 60)
on conflict (id) do update set is_active = true;

-- The frame each of these people wears on the profile, as {user id: item id}. People without a frame, and people whose profile the
-- caller may not see, are simply not in the answer. At most 200 at once (one screen of faces); more are ignored.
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
