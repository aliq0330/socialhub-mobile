-- The rings under the characters leave the games at the owner's request (2027-01-02), and with them the rings in six stores: Körebe, Hangisi Sahte?,
-- Hırsız Polis, Gemideki Hain, Yakan Top and Ejderha Geçidi (docs/GAME-STORE.md).
-- * Whoever bought one gets back exactly what they paid (one entry per ring in the coin ledger, never twice).
-- * A ring that was a prize (ten wins, level 5) or a piece of a set gives its place to another look; whoever had won it gets the new prize.
-- * The rows of the rings stay, switched off: purchases and ledgers point to them.
-- No table, no function and no grant changes. Safe to run twice. Rollback: supabase/rollback/20270331000000_no_rings.down.sql.

do $$
declare
  rings constant text[] := array['korebe_ring', 'hideseek_mark', 'copsrobbers_ring', 'starship_ring', 'dodgeball_ring', 'dragon_ring'];
  r record;
begin
  -- 1. The prizes change hands.
  for r in select * from (values
    ('korebe_ring_gold', 'korebe_lantern_emerald', 'achievement', null::integer, 'korebe_wins_10'),
    ('hideseek_mark_pink', 'hideseek_puff_magic', 'achievement', null, 'hideseek_wins_10'),
    ('dodgeball_ring_lime', 'dodgeball_floor_ocean', 'level', 5, null)) v(old, new, how, lvl, ref)
  loop
    update public.achievements set reward_item = r.new where id = r.ref and reward_item = r.old;
    delete from public.game_unlock_rules where item_id = r.new and kind = 'coin';
    insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values (r.new, r.how, r.lvl, r.ref, null, 1, null)
    on conflict (item_id, kind, coalesce(ref, '')) do nothing;
    perform public._item_grant(o.user_id, r.new, 'migration', r.old) from public.game_item_ownership o where o.item_id = r.old and o.source <> 'purchase';
  end loop;
  update public.game_unlock_rules set collection = '{korebe_band_gold,korebe_lantern_violet,korebe_lantern_ruby}' where item_id = 'korebe_badge_collector' and kind = 'collection';
  update public.game_unlock_rules set collection = '{hideseek_puff_gold,hideseek_wave_ruby,hideseek_sky_moon}' where item_id = 'hideseek_badge_collector' and kind = 'collection';

  -- 2. The coins go back.
  for r in select p.user_id, p.item_id, p.game_id, p.price from public.store_purchases p join public.game_items i on i.id = p.item_id
           where i.category_id = any (rings) and p.price > 0 order by p.user_id, p.item_id
  loop
    perform public._wallet_apply(r.user_id, r.price, 'admin_adjustment', r.game_id, 'withdrawn:' || r.item_id, jsonb_build_object('item', r.item_id, 'withdrawn', true));
  end loop;

  -- 3. Nobody wears or shows one, nobody can get one.
  delete from public.game_equipped_items e using public.game_items i where i.id = e.item_id and i.category_id = any (rings);
  update public.game_store_products p set is_active = false from public.game_items i where i.id = p.item_id and i.category_id = any (rings);
  update public.game_items set is_active = false where category_id = any (rings);
end $$;
