-- Dev Top (game id `giantball`): four arenas (neon street, winter square, harbour, moon base) as the room setting `map`, and new goods in its store:
-- four balls, four heads of the own hook and four patterned wings (docs/GIANTBALL.md, docs/GAME-STORE.md). Data only: no table, no function and no grant changes. Arenas and hooks
-- are free for everybody; a good is a look and changes no result. The rows follow games/giantball/definition.ts and games/shop/catalog.ts (their tests keep them equal). Safe to run twice.
-- Rollback: supabase/rollback/20270409000000_giantball_arenas.down.sql.

update public.games set version = '2.0.0', manifest = manifest || '{"settings": [{"key": "map", "kind": "choice", "options": ["surprise", "street", "winter", "harbor", "moon"], "default": "surprise"},
                  {"key": "minutes", "kind": "choice", "options": [3, 4, 6], "default": 4},
                  {"key": "goals", "kind": "choice", "options": [3, 5, 7, 99], "default": 99},
                  {"key": "sides", "kind": "choice", "options": ["split", "together"], "default": "split"},
                  {"key": "ball", "kind": "choice", "options": ["light", "normal", "heavy"], "default": "normal"},
                  {"key": "orbs", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]}'::jsonb
 where id = 'giantball';

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('giantball_claw', 'giantball', 'claw', null, 202)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('giantball_ball_snow', 'giantball', 'giantball_ball', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"snow"}', 230),
  ('giantball_ball_neon', 'giantball', 'giantball_ball', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"neon"}', 231),
  ('giantball_ball_tiger', 'giantball', 'giantball_ball', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"tiger"}', 232),
  ('giantball_ball_moon', 'giantball', 'giantball_ball', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"moon"}', 233),
  ('giantball_claw_anchor', 'giantball', 'giantball_claw', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"anchor"}', 234),
  ('giantball_claw_star', 'giantball', 'giantball_claw', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"star"}', 235),
  ('giantball_claw_hand', 'giantball', 'giantball_claw', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"hand"}', 236),
  ('giantball_claw_dragon', 'giantball', 'giantball_claw', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"dragon"}', 237),
  ('giantball_glider_check', 'giantball', 'giantball_glider', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"check"}', 238),
  ('giantball_glider_feather', 'giantball', 'giantball_glider', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"feather"}', 239),
  ('giantball_glider_flame', 'giantball', 'giantball_glider', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"flame"}', 240),
  ('giantball_glider_stars', 'giantball', 'giantball_glider', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"stars"}', 241)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('giantball_ball_snow', 'coin', null, null, 100, 1, null),
  ('giantball_ball_neon', 'coin', null, null, 240, 1, null),
  ('giantball_ball_tiger', 'coin', null, null, 520, 3, null),
  ('giantball_ball_moon', 'coin', null, null, 1200, 6, null),
  ('giantball_claw_anchor', 'coin', null, null, 100, 1, null),
  ('giantball_claw_star', 'coin', null, null, 240, 1, null),
  ('giantball_claw_hand', 'coin', null, null, 520, 3, null),
  ('giantball_claw_dragon', 'coin', null, null, 1200, 6, null),
  ('giantball_glider_check', 'coin', null, null, 100, 1, null),
  ('giantball_glider_feather', 'coin', null, null, 240, 1, null),
  ('giantball_glider_flame', 'coin', null, null, 520, 3, null),
  ('giantball_glider_stars', 'coin', null, null, 1200, 6, null)
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('giantball_ball_snow', false, 230),
  ('giantball_ball_neon', false, 231),
  ('giantball_ball_tiger', false, 232),
  ('giantball_ball_moon', true, 233),
  ('giantball_claw_anchor', false, 234),
  ('giantball_claw_star', false, 235),
  ('giantball_claw_hand', false, 236),
  ('giantball_claw_dragon', true, 237),
  ('giantball_glider_check', false, 238),
  ('giantball_glider_feather', false, 239),
  ('giantball_glider_flame', false, 240),
  ('giantball_glider_stars', true, 241)
on conflict (item_id) do update set is_active = true;
