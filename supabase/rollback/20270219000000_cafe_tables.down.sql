-- Undoes 20270219000000_cafe_tables.sql.
delete from public.place_spots where venue_id = 'cafe' and spot in ('okey-b', 'okey-c', 'okey-d');
insert into public.place_spots (venue_id, spot, game_id, seats, title, metric) values
  ('cafe', 'tavla-d', 'backgammon', 2, 'Tavla masası', 'wins'), ('cafe', 'tavla-e', 'backgammon', 2, 'Tavla masası', 'wins')
on conflict (venue_id, spot) do nothing;
