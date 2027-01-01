-- The bag: what a person owns in all games together, in one answer (docs/GAME-STORE.md, "The bag").
--   my_bag()   my things with when they came, whether they are worn in their game or shown on my profile, and how many things each game has in all
-- Things everybody is given at the start, and collections (they are not worn), are left out of both lists. Reads only; nothing else changes.
-- Adds only; may be applied again. Undo: supabase/rollback/20270330000000_bag.down.sql

create or replace function public.my_bag() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  perform public._check_rate('economy_read');
  perform public._economy_ensure_user(me);
  return jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
                'id', i.id, 'game_id', i.game_id, 'slot', c.slot, 'global_slot', case when i.usage_scope <> 'game_only' and 'profile' = any (i.contexts) then c.global_slot end, 'rarity', i.rarity, 'acquired_at', o.acquired_at,
                'worn', exists (select 1 from public.game_equipped_items e where e.user_id = me and e.game_id = i.game_id and e.item_id = i.id),
                'on_profile', exists (select 1 from public.game_equipped_items e where e.user_id = me and e.game_id = 'global' and e.item_id = i.id)
              ) order by o.acquired_at desc, i.id), '[]'::jsonb)
              from public.game_item_ownership o
              join public.game_items i on i.id = o.item_id and i.is_active
              join public.game_item_categories c on c.id = i.category_id
              where o.user_id = me and o.source <> 'starter' and c.slot <> 'collection'),
    'totals', (select coalesce(jsonb_object_agg(t.game_id, t.n), '{}'::jsonb)
               from (select i.game_id, count(*) as n
                     from public.game_items i join public.game_item_categories c on c.id = i.category_id
                     where i.is_active and c.slot <> 'collection' and i.game_id <> 'global'
                       and not exists (select 1 from public.game_unlock_rules r where r.item_id = i.id and r.kind = 'starter')
                     group by i.game_id) t));
end;
$$;
comment on function public.my_bag() is 'Everything the caller owns in all games, newest first, and the number of things to wear per game.';
revoke all on function public.my_bag() from public, anon;
grant execute on function public.my_bag() to authenticated;
