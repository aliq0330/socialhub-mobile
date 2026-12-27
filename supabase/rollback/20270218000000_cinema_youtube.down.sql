-- Rollback of 20270218000000_cinema_youtube.sql: no YouTube in private cinemas. Loses the lists of the open rooms. The three functions are again those of
-- 20270215000000_open_rooms.sql and 20270216000000_places.sql.
create or replace function public._room_clock(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.virtual_rooms; playing boolean; farewell constant interval := interval '3 minutes';
begin
  select * into r from public.virtual_rooms where id = rid and status <> 'closed';
  if not found or r.expires_at is null or r.expires_at > now() then return; end if;
  if r.closing_at is null then
    -- a table that only waits cannot start any more
    update public.game_rooms set status = 'cancelled', updated_at = now() where venue_room_id = rid and status = 'waiting';
    playing := exists (select 1 from public.game_rooms g where g.venue_room_id = rid and g.status = 'in_progress');
    if playing and now() < r.expires_at + interval '1 hour' then return; end if;
    update public.virtual_rooms set closing_at = now() + farewell, updated_at = now() where id = rid and closing_at is null;
  elsif r.closing_at <= now() then
    perform public._shut_room(rid);
  end if;
end;
$$;
create or replace function public.cinema_now(venue_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(venue_room); s record; k text;
begin
  select v.kind into k from public.virtual_rooms v where v.id = venue_room and v.venue_id = 'cinema-hall';
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into s from public._cinema_show(venue_room);
  return jsonb_build_object('now', now(), 'kind', k, 'film', s.film, 'starts_at', s.starts_at, 'ends_at', s.ends_at,
    'next', case when k = 'open' then (select coalesce(jsonb_agg(jsonb_build_object('film', p.film, 'starts_at', p.starts_at) order by p.starts_at), '[]'::jsonb) from public._cinema_programme(now()) p) else '[]'::jsonb end,
    'tickets', (select coalesce(jsonb_object_agg(t.film, jsonb_build_object('times', t.times, 'stars', t.stars, 'first_at', t.first_at)), '{}'::jsonb) from public.cinema_tickets t where t.user_id = me),
    'stars', (select coalesce(jsonb_object_agg(x.film, jsonb_build_object('mean', x.mean, 'count', x.n)), '{}'::jsonb)
                from (select t.film, round(avg(t.stars), 1) as mean, count(t.stars) as n from public.cinema_tickets t where t.stars is not null group by t.film) x));
end;
$$;
create or replace function public.cinema_choose(venue_room uuid, film_id text, in_minutes integer default 1) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._place_me(venue_room);
begin
  if not exists (select 1 from public.virtual_rooms v where v.id = venue_room and v.venue_id = 'cinema-hall' and v.kind <> 'open' and (v.host_id = me or v.owner_id = me)) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  perform public._check_rate('cinema_action');
  if film_id is null then delete from public.cinema_shows s where s.room_id = venue_room;
  else
    if not exists (select 1 from public.cinema_films f where f.id = film_id) or coalesce(in_minutes, -1) not between 0 and 30 then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    insert into public.cinema_shows (room_id, film, starts_at) values (venue_room, film_id, now() + make_interval(mins => in_minutes, secs => 10))
    on conflict (room_id) do update set film = excluded.film, starts_at = excluded.starts_at;
  end if;
  perform public._place_emit(venue_room, 'cinema');
  return public.cinema_now(venue_room);
end;
$$;
drop function if exists public.cinema_video(uuid, text, jsonb), public._cinema_runs(uuid), public._cinema_roll(uuid), public._cinema_next(uuid, uuid), public._cinema_at(public.cinema_screens);
drop table if exists public.cinema_screens, public.cinema_videos;
delete from public.chat_limits where action = 'cinema_video';
