-- Rollback of 20270216000000_places.sql: tables of the venues, records, treats, DJ desk and cinema programme. Loses the boards, DJ hearts and cinema tickets.
drop trigger if exists game_results_place on public.game_results;
drop function if exists public.place_play(uuid, text), public.place_start(uuid, text), public.place_stand_up(uuid), public.place_tables(uuid), public.place_board(text),
  public.place_treat(uuid, text, uuid, uuid, integer), public.club_now(uuid), public.club_do(uuid, text, jsonb), public.cinema_now(uuid), public.cinema_choose(uuid, text, integer),
  public.cinema_stub(uuid), public.cinema_rate(text, integer);
drop function if exists public._place_result(), public._place_first(text, text, date, boolean), public._place_week(), public._place_start(uuid), public._place_clean(uuid),
  public._club_json(uuid, uuid), public._club_advance(uuid, boolean), public._club_radio(timestamptz), public._cinema_show(uuid), public._cinema_programme(timestamptz),
  public._place_emit(uuid, text, jsonb), public._place_me(uuid);
drop table if exists public.club_likes, public.club_queue, public.club_state, public.club_djs, public.club_tracks, public.cinema_tickets, public.cinema_shows, public.cinema_films,
  public.place_records, public.place_spots;
drop index if exists public.game_rooms_spot_idx;
alter table public.game_rooms drop column if exists spot, drop column if exists place;
delete from public.place_prices where id like 'treat_%';
delete from public.chat_limits where action in ('place_treat', 'club_action', 'cinema_action');
update public.chat_limits set max_count = 6 where action = 'game_venue_tables' and max_count = 16;
