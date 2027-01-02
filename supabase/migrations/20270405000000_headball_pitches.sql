-- Kafa Topu (game id `headball`): four pitches to choose from, each with a small rule of its own, and two new shelves in its store: goals and ball trails
-- (docs/HEADBALL.md, docs/GAME-STORE.md). Data only: no table, no function and no grant changes. Pitches and skills are free for everybody; a good is a look
-- and changes no result. The rows follow games/headball/definition.ts and games/shop/catalog.ts (their tests keep them equal). Safe to run twice.
-- Rollback: supabase/rollback/20270405000000_headball_pitches.down.sql.

update public.games set version = '2.0.0', manifest = manifest || '{"settings": [{"key": "map", "kind": "choice", "options": ["surprise", "street", "roof", "winter", "stadium"], "default": "surprise"},
                  {"key": "length", "kind": "choice", "options": [60, 90, 150], "default": 90},
                  {"key": "goals", "kind": "choice", "options": [3, 5, 7, 0], "default": 7},
                  {"key": "extras", "kind": "choice", "options": ["on", "off"], "default": "on"}]}'::jsonb
 where id = 'headball';

-- the game in a chat knows the new settings too
update public.chat_game_kinds set settings = settings || '{"map": "surprise"}'::jsonb where game_id = 'headball';

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('headball_goal', 'headball', 'goal', null, 180),
  ('headball_trace', 'headball', 'trace', null, 181)
on conflict (id) do nothing;

insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  ('headball_goal_sea', 'headball', 'headball_goal', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"sea"}', 190),
  ('headball_goal_candy', 'headball', 'headball_goal', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"candy"}', 191),
  ('headball_goal_neon', 'headball', 'headball_goal', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"neon"}', 192),
  ('headball_goal_gold', 'headball', 'headball_goal', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 193),
  ('headball_trace_berry', 'headball', 'headball_trace', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"berry"}', 194),
  ('headball_trace_ice', 'headball', 'headball_trace', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"ice"}', 195),
  ('headball_trace_rainbow', 'headball', 'headball_trace', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"rainbow"}', 196),
  ('headball_trace_comet', 'headball', 'headball_trace', 'legendary', 'game_only', '{game}', 'deny', 0, '{"style":"comet"}', 197)
on conflict (id) do update set is_active = true;

insert into public.game_unlock_rules (item_id, kind, level, ref, price_coins, min_level, collection) values
  ('headball_goal_sea', 'coin', null, null, 100, 1, null),
  ('headball_goal_candy', 'coin', null, null, 240, 1, null),
  ('headball_goal_neon', 'coin', null, null, 520, 3, null),
  ('headball_goal_gold', 'coin', null, null, 1200, 6, null),
  ('headball_trace_berry', 'coin', null, null, 100, 1, null),
  ('headball_trace_ice', 'coin', null, null, 240, 1, null),
  ('headball_trace_rainbow', 'coin', null, null, 520, 3, null),
  ('headball_trace_comet', 'coin', null, null, 1200, 6, null)
on conflict (item_id, kind, coalesce(ref, '')) do nothing;

insert into public.game_store_products (item_id, featured, sort_order) values
  ('headball_goal_sea', false, 190),
  ('headball_goal_candy', false, 191),
  ('headball_goal_neon', false, 192),
  ('headball_goal_gold', true, 193),
  ('headball_trace_berry', false, 194),
  ('headball_trace_ice', false, 195),
  ('headball_trace_rainbow', false, 196),
  ('headball_trace_comet', true, 197)
on conflict (item_id) do update set is_active = true;
