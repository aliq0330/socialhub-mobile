-- The café was rebuilt: four square okey tables (one chair on each side) and three small tables for backgammon instead of one long table and five round ones.
-- The first okey table and tavla-a..c keep their ids, so their winners' boards stay. Rollback: supabase/rollback/20270219000000_cafe_tables.down.sql
insert into public.place_spots (venue_id, spot, game_id, seats, title, metric) values
  ('cafe', 'okey-b', 'okey', 4, 'Okey masası', 'wins'), ('cafe', 'okey-c', 'okey', 4, 'Okey masası', 'wins'), ('cafe', 'okey-d', 'okey', 4, 'Okey masası', 'wins')
on conflict (venue_id, spot) do nothing;

delete from public.place_spots where venue_id = 'cafe' and spot in ('tavla-d', 'tavla-e');
