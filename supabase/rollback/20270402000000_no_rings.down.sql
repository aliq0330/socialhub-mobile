-- Rollback of 20270402000000_no_rings.sql: the rings are for sale again, the prizes and sets are the old ones. Coins that were given back and
-- prizes that were given stay with their people.
do $$
declare
  rings constant text[] := array['korebe_ring', 'hideseek_mark', 'copsrobbers_ring', 'starship_ring', 'dodgeball_ring', 'dragon_ring'];
  r record;
begin
  update public.game_items set is_active = true where category_id = any (rings);
  update public.game_store_products p set is_active = true from public.game_items i where i.id = p.item_id and i.category_id = any (rings);
  for r in select * from (values
    ('korebe_ring_gold', 'korebe_lantern_emerald', 'achievement', 'korebe_wins_10', 520, 3),
    ('hideseek_mark_pink', 'hideseek_puff_magic', 'achievement', 'hideseek_wins_10', 520, 3),
    ('dodgeball_ring_lime', 'dodgeball_floor_ocean', 'level', null, 240, 1)) v(old, new, how, ref, price, lvl)
  loop
    update public.achievements set reward_item = r.old where id = r.ref and reward_item = r.new;
    delete from public.game_unlock_rules where item_id = r.new and kind = r.how;
    insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values (r.new, 'coin', null, null, r.price, r.lvl, null)
    on conflict (item_id, kind, coalesce(ref, '')) do nothing;
  end loop;
  update public.game_unlock_rules set collection = '{korebe_band_gold,korebe_ring_gold,korebe_lantern_ruby}' where item_id = 'korebe_badge_collector' and kind = 'collection';
  update public.game_unlock_rules set collection = '{hideseek_puff_gold,hideseek_mark_gold,hideseek_sky_moon}' where item_id = 'hideseek_badge_collector' and kind = 'collection';
end $$;
