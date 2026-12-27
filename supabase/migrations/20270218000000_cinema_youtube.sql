-- YouTube in a private cinema (docs/PLACES.md §6): the host makes a list, everybody sees the same video at the same second.
--  * Only the address (video id), title and channel are kept, never a picture or sound; YouTube's own player shows the video on each phone.
--  * The screen has one moment: position `at_s` at `stamp`, running or paused. Every phone counts from there.
--  * How long a video is, only the player knows: the host's phone tells it, and the server goes on to the next one by itself.
--  * A room whose time is up lets the film or video that runs come to its end (two hours at most), starts nothing new and closes three minutes later.
-- Written by the functions below only. Safe to run twice. Rollback: supabase/rollback/20270218000000_cinema_youtube.down.sql

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('cinema_video', 60, 60, 'list and player of a private cinema per user per minute')
on conflict (action) do nothing;

create table if not exists public.cinema_videos (
  id       uuid primary key default gen_random_uuid(),
  room_id  uuid not null references public.virtual_rooms(id) on delete cascade,
  video    text not null check (video ~ '^[A-Za-z0-9_-]{11}$'),
  title    text not null check (char_length(title) between 1 and 200),
  channel  text not null default '' check (char_length(channel) <= 100),
  place    double precision not null,
  added_at timestamptz not null default now()
);
create index if not exists cinema_videos_room_idx on public.cinema_videos (room_id, place);
create table if not exists public.cinema_screens (
  room_id uuid primary key references public.virtual_rooms(id) on delete cascade,
  item    uuid not null,
  video   text not null check (video ~ '^[A-Za-z0-9_-]{11}$'),
  title   text not null,
  channel text not null default '',
  seconds integer check (seconds between 1 and 86400),
  playing boolean not null default true,
  at_s    double precision not null default 0,
  stamp   timestamptz not null default now()
);
alter table public.cinema_videos enable row level security;
alter table public.cinema_screens enable row level security;
revoke all on public.cinema_videos, public.cinema_screens from anon, authenticated;

create or replace function public._cinema_at(s public.cinema_screens) returns double precision
language sql stable set search_path = '' as $$
  select s.at_s + case when s.playing then extract(epoch from now() - s.stamp) else 0 end;
$$;

-- The next one of the list comes on the screen; with an empty list, or in a room whose time is up, the screen goes dark.
create or replace function public._cinema_next(rid uuid, wanted uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.cinema_videos;
begin
  delete from public.cinema_screens s where s.room_id = rid;
  if public._room_time_up(rid) then return; end if;
  select * into v from public.cinema_videos x where x.room_id = rid and (wanted is null or x.id = wanted) order by x.place, x.added_at limit 1;
  if not found then return; end if;
  delete from public.cinema_videos x where x.id = v.id;
  delete from public.cinema_shows x where x.room_id = rid;
  insert into public.cinema_screens (room_id, item, video, title, channel) values (rid, v.id, v.video, v.title, v.channel);
end;
$$;

-- What has come to its end gives way. Asked by every phone that looks, so nobody has to be the one who switches.
create or replace function public._cinema_roll(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.cinema_screens;
begin
  select * into s from public.cinema_screens x where x.room_id = rid for update;
  if found and s.playing and s.seconds is not null and public._cinema_at(s) >= s.seconds + 1 then
    perform public._cinema_next(rid);
    perform public._place_emit(rid, 'cinema');
  end if;
end;
$$;

-- Does something still run that began in time? A pause and a video of unknown length count for a few minutes only.
create or replace function public._cinema_runs(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cinema_screens s where s.room_id = rid
                   and case when s.playing and s.seconds is not null then public._cinema_at(s) < s.seconds else s.stamp > now() - interval '5 minutes' end)
      or exists (select 1 from public.cinema_shows h join public.cinema_films f on f.id = h.film
                  where h.room_id = rid and h.starts_at <= now() and h.starts_at + make_interval(secs => f.seconds) > now());
$$;

-- As in 20270215000000_open_rooms.sql, and a film that runs is seen to its end.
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
    if now() < r.expires_at + interval '2 hours' and public._cinema_runs(rid) then return; end if;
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
  perform public._cinema_roll(venue_room);
  select * into s from public._cinema_show(venue_room);
  return jsonb_build_object('now', now(), 'kind', k, 'film', s.film, 'starts_at', s.starts_at, 'ends_at', s.ends_at,
    'next', case when k = 'open' then (select coalesce(jsonb_agg(jsonb_build_object('film', p.film, 'starts_at', p.starts_at) order by p.starts_at), '[]'::jsonb) from public._cinema_programme(now()) p) else '[]'::jsonb end,
    'video', (select jsonb_build_object('item', c.item, 'video', c.video, 'title', c.title, 'channel', c.channel, 'seconds', c.seconds, 'playing', c.playing, 'at', public._cinema_at(c))
                from public.cinema_screens c where c.room_id = venue_room),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('item', c.id, 'video', c.video, 'title', c.title, 'channel', c.channel) order by c.place, c.added_at), '[]'::jsonb)
               from public.cinema_videos c where c.room_id = venue_room),
    'tickets', (select coalesce(jsonb_object_agg(t.film, jsonb_build_object('times', t.times, 'stars', t.stars, 'first_at', t.first_at)), '{}'::jsonb) from public.cinema_tickets t where t.user_id = me),
    'stars', (select coalesce(jsonb_object_agg(x.film, jsonb_build_object('mean', x.mean, 'count', x.n)), '{}'::jsonb)
                from (select t.film, round(avg(t.stars), 1) as mean, count(t.stars) as n from public.cinema_tickets t where t.stars is not null group by t.film) x));
end;
$$;

-- As in 20270216000000_places.sql; a film takes a video off the screen, and nothing begins once the time is up.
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
    if public._room_time_up(venue_room) then raise exception 'room_time_up' using errcode = 'P0001'; end if;
    delete from public.cinema_screens s where s.room_id = venue_room;
    insert into public.cinema_shows (room_id, film, starts_at) values (venue_room, film_id, now() + make_interval(mins => in_minutes, secs => 10))
    on conflict (room_id) do update set film = excluded.film, starts_at = excluded.starts_at;
  end if;
  perform public._place_emit(venue_room, 'cinema');
  return public.cinema_now(venue_room);
end;
$$;

-- The list and the player. Only the host acts; a guest's phone may only say how long a video is, as long as nobody has.
--   add {video, title, channel} · play / first / remove {item} · next · clear
--   pause / resume / seek {item, at} · length {item, seconds} · broken {item}: `item` is what the phone has on its screen; an answer about an older one is ignored
create or replace function public.cinema_video(venue_room uuid, act text, value jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._place_me(venue_room);
  host boolean;
  s    public.cinema_screens;
  it   uuid;
  at   double precision;
  len  integer;
  name text;
begin
  select v.host_id = me or v.owner_id = me into host from public.virtual_rooms v where v.id = venue_room and v.venue_id = 'cinema-hall' and v.kind <> 'open' for update;
  if not found or (not coalesce(host, false) and act is distinct from 'length') then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  perform public._check_rate('cinema_video');
  if value ->> 'item' ~ '^[0-9a-f-]{36}$' then it := (value ->> 'item')::uuid; end if;
  if jsonb_typeof(value -> 'at') = 'number' then at := least(86400, greatest(0, (value ->> 'at')::double precision)); end if;
  select * into s from public.cinema_screens x where x.room_id = venue_room;

  if act = 'add' then
    if public._room_time_up(venue_room) then raise exception 'room_time_up' using errcode = 'P0001'; end if;
    name := left(btrim(regexp_replace(coalesce(value ->> 'title', ''), '[[:cntrl:]]+', ' ', 'g')), 200);
    if coalesce(value ->> 'video', '') !~ '^[A-Za-z0-9_-]{11}$' or name = '' then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
    if (select count(*) from public.cinema_videos x where x.room_id = venue_room) >= 20 then raise exception 'video_list_full' using errcode = 'P0001'; end if;
    -- what stays behind in closed rooms is not kept
    delete from public.cinema_videos x using public.virtual_rooms v where v.id = x.room_id and v.status = 'closed' and v.closed_at < now() - interval '1 day';
    delete from public.cinema_screens x using public.virtual_rooms v where v.id = x.room_id and v.status = 'closed' and v.closed_at < now() - interval '1 day';
    insert into public.cinema_videos (room_id, video, title, channel, place)
      values (venue_room, value ->> 'video', name, left(btrim(regexp_replace(coalesce(value ->> 'channel', ''), '[[:cntrl:]]+', ' ', 'g')), 100),
              coalesce((select max(x.place) from public.cinema_videos x where x.room_id = venue_room), 0) + 1);
    if s.room_id is null and not exists (select 1 from public.cinema_shows h join public.cinema_films f on f.id = h.film where h.room_id = venue_room and h.starts_at + make_interval(secs => f.seconds) > now()) then
      perform public._cinema_next(venue_room);
    end if;
  elsif act in ('play', 'first', 'remove') then
    if not exists (select 1 from public.cinema_videos x where x.id = it and x.room_id = venue_room) then raise exception 'not_found' using errcode = 'P0001'; end if;
    if act = 'remove' then delete from public.cinema_videos x where x.id = it;
    elsif act = 'first' then update public.cinema_videos x set place = (select min(y.place) - 1 from public.cinema_videos y where y.room_id = venue_room) where x.id = it;
    else
      if public._room_time_up(venue_room) then raise exception 'room_time_up' using errcode = 'P0001'; end if;
      perform public._cinema_next(venue_room, it);
    end if;
  elsif act = 'next' then perform public._cinema_next(venue_room);
  elsif act = 'clear' then
    delete from public.cinema_videos x where x.room_id = venue_room;
    delete from public.cinema_screens x where x.room_id = venue_room;
  elsif act in ('pause', 'resume', 'seek', 'length', 'broken') then
    if s.item is distinct from it or it is null then return public.cinema_now(venue_room); end if;
    if act = 'broken' then perform public._cinema_next(venue_room);
    elsif act = 'length' then
      len := case when jsonb_typeof(value -> 'seconds') = 'number' and (value ->> 'seconds')::numeric between 1 and 86400 then floor((value ->> 'seconds')::numeric)::integer end;
      if len is null then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
      if s.seconds is not distinct from len or (not host and s.seconds is not null) then return public.cinema_now(venue_room); end if;
      update public.cinema_screens x set seconds = len where x.room_id = venue_room;
    else
      update public.cinema_screens x set at_s = least(coalesce(at, public._cinema_at(s)), coalesce(s.seconds, 86400)), stamp = now(),
        playing = case act when 'pause' then false when 'resume' then true else x.playing end where x.room_id = venue_room;
    end if;
  else raise exception 'invalid_settings' using errcode = 'P0001';
  end if;
  perform public._place_emit(venue_room, 'cinema');
  return public.cinema_now(venue_room);
end;
$$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure::text as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('_cinema_at', '_cinema_next', '_cinema_roll', '_cinema_runs', '_room_clock', 'cinema_now', 'cinema_choose', 'cinema_video') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if left(f.proname, 1) <> '_' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
