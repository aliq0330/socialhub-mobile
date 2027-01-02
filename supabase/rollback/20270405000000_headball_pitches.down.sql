-- Takes 20270405000000_headball_pitches.sql back: rooms of the game choose no pitch (rooms that did keep the word; the app of this state does not
-- read it), and the eight goods leave the store.

update public.games set version = '1.0.0', manifest = manifest || '{"settings": [{"key": "length", "kind": "choice", "options": [60, 90, 150], "default": 90},
                  {"key": "goals", "kind": "choice", "options": [3, 5, 7, 0], "default": 7},
                  {"key": "extras", "kind": "choice", "options": ["on", "off"], "default": "on"}]}'::jsonb
 where id = 'headball';

update public.chat_game_kinds set settings = settings - '{map}'::text[] where game_id = 'headball';

-- the goods stay in the tables, because inventories and ledgers point to them and nobody loses what they bought
update public.game_store_products set is_active = false where item_id in ('headball_goal_sea', 'headball_goal_candy', 'headball_goal_neon', 'headball_goal_gold', 'headball_trace_berry', 'headball_trace_ice', 'headball_trace_rainbow', 'headball_trace_comet');
