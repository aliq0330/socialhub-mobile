-- Chips: play money that is staked at a table (docs/GAME-CHIPS.md).
--
-- Every chip game has its own chips. They are not coins: they cannot be bought, given away, turned into coins or used in another game, and no shop
-- takes them. Everybody starts with 1,000 in each game. A table has an entry (50, 250 or 1,000; chess stops at 500); the entries go into the pot
-- when the match starts and are paid out when the database has written the result:
--   two players            the winner takes the pot
--   three or more          the second gets the entry back, the winner takes the rest
--   pairs / sides          the winning side shares the pot
--   a draw, a match that was cancelled or never finished: everybody gets the entry back
--   somebody who left      loses the entry
-- Coins, XP, missions and achievements do not know about chips: a friendly table and a big table pay the same coins.
--
-- The server decides everything: a phone only says which table it wants. Balances change in this file's functions only, one ledger row for each
-- change, one key for each reason, so nothing can be paid twice. A match whose result could not be paid out (or that nobody finished) is put
-- right the next time one of its players opens the game's page (_chips_recover).
--
-- Additive: no existing function changes its signature, rooms without a stake work exactly as before. Safe to run twice.
-- Rollback: supabase/rollback/20270125000000_game_chips.down.sql.

-- ---------------------------------------------------------------------------
-- Which games, which tables, how much
-- ---------------------------------------------------------------------------
create table if not exists public.chip_games (
  game_id    text primary key references public.economy_scopes (id) on delete cascade,
  seats      integer check (seats between 2 and 12),
  sort_order integer not null default 0,
  is_active  boolean not null default true
);
comment on column public.chip_games.seats is 'Exact number of players of a chip table; null = as many as the game allows. Set where the game would put a computer into an empty chair.';

create table if not exists public.chip_tables (
  game_id   text    not null references public.chip_games (game_id) on delete cascade,
  stake     integer not null check (stake between 1 and 100000),
  min_level integer not null default 1 check (min_level between 1 and 99),
  is_active boolean not null default true,
  primary key (game_id, stake)
);

create table if not exists public.chip_wallets (
  user_id      uuid    not null references auth.users (id) on delete cascade,
  game_id      text    not null references public.chip_games (game_id) on delete cascade,
  balance      bigint  not null default 0 check (balance >= 0),
  last_free_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (user_id, game_id)
);

create table if not exists public.chip_transactions (
  id            bigint generated always as identity primary key,
  user_id       uuid    not null references auth.users (id) on delete cascade,
  game_id       text    not null references public.chip_games (game_id) on delete cascade,
  delta         bigint  not null check (delta <> 0),
  balance_after bigint  not null check (balance_after >= 0),
  kind          text    not null check (kind in ('start', 'free', 'stake', 'payout', 'refund')),
  match_id      uuid,
  idem_key      text    not null,
  created_at    timestamptz not null default now(),
  unique (user_id, game_id, idem_key)
);
create index if not exists chip_transactions_user_idx on public.chip_transactions (user_id, game_id, id desc);

-- The entries on a table while the match runs. match_id is a game_sessions id, or the id of an Okey table (its server keeps its own matches),
-- so there is no foreign key.
create table if not exists public.chip_holds (
  match_id   uuid    not null,
  user_id    uuid    not null references auth.users (id) on delete cascade,
  game_id    text    not null references public.chip_games (game_id) on delete cascade,
  stake      integer not null check (stake > 0),
  status     text    not null default 'held' check (status in ('held', 'settled', 'refunded')),
  payout     bigint  not null default 0 check (payout >= 0),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  primary key (match_id, user_id)
);
create index if not exists chip_holds_open_idx on public.chip_holds (user_id, game_id) where status = 'held';

do $$
declare t text;
begin
  foreach t in array array['chip_games', 'chip_tables', 'chip_wallets', 'chip_transactions', 'chip_holds'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

alter table public.game_rooms add column if not exists stake integer not null default 0 check (stake >= 0);
alter table public.game_matchmaking_queue add column if not exists stake integer not null default 0 check (stake >= 0);
comment on column public.game_rooms.stake is 'Entry of a chip table; 0 = a friendly table.';

insert into public.chip_games (game_id, seats, sort_order) values
  ('batak', 4, 1),
  ('rummy51', null, 2),
  ('king', 4, 3),
  ('pisti', null, 4),
  ('bluff', null, 5),
  ('okey', 4, 6),
  ('backgammon', null, 7),
  ('domino', null, 8),
  ('chess', null, 9),
  ('checkers', null, 10),
  ('mangala', null, 11),
  ('fourup', null, 12),
  ('battleship', null, 13),
  ('ludo', null, 14),
  ('pool', null, 15),
  ('hockey', null, 16),
  ('headball', null, 17),
  ('memory', null, 18)
on conflict (game_id) do nothing;

insert into public.chip_tables (game_id, stake, min_level)
select g.game_id, v.stake, v.min_level from public.chip_games g cross join (values (50, 1), (250, 3), (1000, 6)) v(stake, min_level)
where g.game_id <> 'chess'
on conflict (game_id, stake) do nothing;
-- Chess: a phone can ask a chess program for every move, so its biggest table is smaller.
insert into public.chip_tables (game_id, stake, min_level) values ('chess', 50, 1), ('chess', 250, 3), ('chess', 500, 6)
on conflict (game_id, stake) do nothing;

insert into public.economy_settings (key, int_value, note) values
  ('chips_start', 1000, 'chips everybody starts with in each chip game'),
  ('chips_free_amount', 200, 'free chips of one claim'),
  ('chips_free_below', 200, 'free chips are given only below this many chips, those on a table included'),
  ('chips_free_hours', 4, 'hours between two claims of free chips in one game')
on conflict (key) do nothing;

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('chips_free', 20, 60, 'claims of free chips'),
  ('chips_read', 120, 60, 'reads of a chip balance')
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- The purse
-- ---------------------------------------------------------------------------
-- My chips in one game, locked. The first look gives the starting chips.
create or replace function public._chip_wallet(uid uuid, gid text) returns public.chip_wallets
language plpgsql security definer set search_path = '' as $$
declare
  w     public.chip_wallets;
  start int := public._setting('chips_start');
begin
  insert into public.chip_wallets (user_id, game_id, balance) values (uid, gid, start) on conflict (user_id, game_id) do nothing;
  if found and start > 0 then
    insert into public.chip_transactions (user_id, game_id, delta, balance_after, kind, idem_key) values (uid, gid, start, start, 'start', 'start');
  end if;
  select * into w from public.chip_wallets x where x.user_id = uid and x.game_id = gid for update;
  return w;
end;
$$;

-- The only place that changes a balance. The same key a second time changes nothing.
create or replace function public._chip_apply(uid uuid, gid text, amount bigint, why text, match uuid, key text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare w public.chip_wallets := public._chip_wallet(uid, gid);
begin
  if amount = 0 or exists (select 1 from public.chip_transactions t where t.user_id = uid and t.game_id = gid and t.idem_key = key) then return w.balance; end if;
  if w.balance + amount < 0 then raise exception 'chips_short' using errcode = 'P0001'; end if;
  update public.chip_wallets set balance = balance + amount, updated_at = now() where user_id = uid and game_id = gid returning * into w;
  insert into public.chip_transactions (user_id, game_id, delta, balance_after, kind, match_id, idem_key) values (uid, gid, amount, w.balance, why, match, key);
  return w.balance;
end;
$$;

-- Why this person may not sit at this table; null = they may. Changes nothing.
create or replace function public._chips_refusal(uid uuid, gid text, entry integer) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when t.stake is null then 'chips_table'
    when public._scope_level(uid, gid) < t.min_level then 'chips_level'
    when coalesce((select w.balance from public.chip_wallets w where w.user_id = uid and w.game_id = gid), public._setting('chips_start')) < t.stake then 'chips_short'
  end
  from (select 1) one
  left join public.chip_tables t on t.game_id = gid and t.stake = entry and t.is_active and exists (select 1 from public.chip_games g where g.game_id = gid and g.is_active);
$$;

-- ---------------------------------------------------------------------------
-- A match: entries in, pot out
-- ---------------------------------------------------------------------------
-- Everybody's entry goes on the table, or nobody's. Purses are always locked in the same order, so two matches never wait for each other.
create or replace function public._chips_hold(match uuid, gid text, players uuid[], entry integer) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  for u in select distinct p from unnest(players) p order by p loop
    perform public._chip_apply(u, gid, -entry, 'stake', match, 'stake:' || match::text);
    insert into public.chip_holds (match_id, user_id, game_id, stake) values (match, u, gid, entry) on conflict (match_id, user_id) do nothing;
  end loop;
end;
$$;

create or replace function public._chips_refund(match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare h public.chip_holds;
begin
  for h in select * from public.chip_holds x where x.match_id = match and x.status = 'held' order by x.user_id for update loop
    perform public._chip_apply(h.user_id, h.game_id, h.stake, 'refund', match, 'back:' || match::text);
    update public.chip_holds set status = 'refunded', payout = h.stake, settled_at = now() where match_id = match and user_id = h.user_id;
  end loop;
end;
$$;

-- `amount` in `n` whole parts: the first ones get the odd chips, so that the parts always add up.
create or replace function public._chip_share(amount bigint, n bigint, i bigint) returns bigint
language sql immutable set search_path = '' as $$
  select amount / n + case when i <= amount % n then 1 else 0 end;
$$;

-- `players`: one object for each person, {user_id, win, left, place}. `win` = first, alone or together (a side, a draw). `sides` = a match of
-- sides (pairs), where nobody is second. Nobody won (or no list) = everybody gets the entry back. Settles once.
create or replace function public._chips_settle(match uuid, players jsonb, sides boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n    int;
  pot  bigint;
  back bigint := 0;
  top  int;
  h    record;
begin
  perform 1 from public.chip_holds x where x.match_id = match and x.status = 'held' order by x.user_id for update;
  select count(*), coalesce(sum(x.stake), 0) into n, pot from public.chip_holds x where x.match_id = match and x.status = 'held';
  if n = 0 then return; end if;
  select count(*) into top from public.chip_holds x join jsonb_array_elements(players) r on (r->>'user_id')::uuid = x.user_id
    where x.match_id = match and x.status = 'held' and (r->>'win')::boolean and not (r->>'left')::boolean;
  if top = 0 then
    perform public._chips_refund(match);
    return;
  end if;
  if top = 1 and n >= 3 and not coalesce(sides, false)
     and exists (select 1 from public.chip_holds x join jsonb_array_elements(players) r on (r->>'user_id')::uuid = x.user_id
                 where x.match_id = match and not (r->>'win')::boolean and not (r->>'left')::boolean) then
    back := pot / n;
  end if;
  for h in
    with p as (
      select x.user_id, x.game_id, (r->>'win')::boolean and not (r->>'left')::boolean as first, not (r->>'left')::boolean as there, (r->>'place')::int as place
      from public.chip_holds x left join jsonb_array_elements(players) r on (r->>'user_id')::uuid = x.user_id
      where x.match_id = match and x.status = 'held'
    ), q as (
      select p.*, coalesce(not first and there and place = min(place) filter (where not first and there) over (), false) as second from p
    )
    select q.user_id, q.game_id, case
        when first then public._chip_share(pot - back, top, row_number() over (partition by first order by user_id))
        when second and back > 0 then public._chip_share(back, count(*) filter (where second) over (), row_number() over (partition by second order by user_id))
        else 0 end as gets
    from q order by q.user_id
  loop
    perform public._chip_apply(h.user_id, h.game_id, h.gets, 'payout', match, 'back:' || match::text);
    update public.chip_holds set status = 'settled', payout = h.gets, settled_at = now() where match_id = match and user_id = h.user_id;
  end loop;
end;
$$;

-- A finished match of the room engine: the places as public.game_results has them.
create or replace function public._chips_settle_session(sid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  players jsonb;
  sides   boolean;
begin
  if not exists (select 1 from public.chip_holds x where x.match_id = sid and x.status = 'held') then return; end if;
  select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'win', r.outcome in ('win', 'draw'), 'left', coalesce((r.metadata->>'left')::boolean, false), 'place', r.rank))
    into players from public.game_results r where r.session_id = sid;
  if players is null then return; end if;
  select case when jsonb_typeof(s.state->'winners') = 'array' then jsonb_array_length(s.state->'winners') > 1 else false end into sides
    from public.game_sessions s where s.id = sid;
  perform public._chips_settle(sid, players, sides);
end;
$$;

-- ---------------------------------------------------------------------------
-- The room engine calls them
-- ---------------------------------------------------------------------------
-- Sitting down at a chip table: enough chips and the level. Watching is free.
create or replace function public._chips_seat() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r   public.game_rooms;
  why text;
begin
  if new.status <> 'joined' or new.role <> 'player' then return new; end if;
  if tg_op = 'UPDATE' and old.status = 'joined' and old.role = 'player' then return new; end if;
  select * into r from public.game_rooms where id = new.room_id;
  if coalesce(r.stake, 0) = 0 then return new; end if;
  why := public._chips_refusal(new.user_id, r.game_id, r.stake);
  if why is not null then raise exception '%', why using errcode = 'P0001'; end if;
  return new;
end;
$$;
drop trigger if exists game_room_participants_chips on public.game_room_participants;
create trigger game_room_participants_chips before insert or update of status, role on public.game_room_participants
  for each row execute function public._chips_seat();

-- The match starts: every entry goes on the table in the same transaction. One person without the chips = the match does not start.
create or replace function public._chips_start() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r     public.game_rooms;
  seats int;
begin
  select * into r from public.game_rooms where id = new.room_id;
  if coalesce(r.stake, 0) = 0 then return null; end if;
  select c.seats into seats from public.chip_games c where c.game_id = new.game_id;
  if cardinality(new.players) < coalesce(seats, 2) then raise exception 'not_enough_players' using errcode = 'P0001'; end if;
  perform public._chips_hold(new.id, new.game_id, new.players, r.stake);
  return null;
end;
$$;
drop trigger if exists game_sessions_chips_start on public.game_sessions;
create trigger game_sessions_chips_start after insert on public.game_sessions
  for each row execute function public._chips_start();

-- The match ends: all results of a match are written in one statement. A failure here never undoes the match (_chips_recover pays later).
create or replace function public._chips_done() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  for sid in select distinct x.session_id from rows x loop
    begin
      perform public._chips_settle_session(sid);
    exception when others then raise warning 'chips not settled for session %: %', sid, sqlerrm;
    end;
  end loop;
  return null;
end;
$$;
drop trigger if exists game_results_chips on public.game_results;
create trigger game_results_chips after insert on public.game_results
  referencing new table as rows for each statement execute function public._chips_done();

create or replace function public._chips_cancelled() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform public._chips_refund(new.id);
  exception when others then raise warning 'chips not given back for session %: %', new.id, sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists game_sessions_chips_cancelled on public.game_sessions;
create trigger game_sessions_chips_cancelled after update of status on public.game_sessions
  for each row when (new.status = 'cancelled' and old.status <> 'cancelled') execute function public._chips_cancelled();

-- Entries of mine that are still on a table although nobody plays there any more.
create or replace function public._chips_recover(uid uuid, gid text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  h  public.chip_holds;
  st text;
  rm uuid;
begin
  for h in select * from public.chip_holds x where x.user_id = uid and x.game_id = gid and x.status = 'held' order by x.created_at limit 5 loop
    begin
      if gid = 'okey' then
        -- its server writes the result when the match ends; after six hours there will be none
        if h.created_at < now() - interval '6 hours' then perform public._chips_refund(h.match_id); end if;
        continue;
      end if;
      select s.status, s.room_id into st, rm from public.game_sessions s where s.id = h.match_id;
      if not found or st = 'cancelled' then
        perform public._chips_refund(h.match_id);
      elsif st = 'completed' then
        perform public._chips_settle_session(h.match_id);
      elsif h.created_at < now() - interval '2 hours'
            and not exists (select 1 from public.game_room_participants p where p.room_id = rm and p.status = 'joined' and p.last_seen_at > now() - interval '2 hours') then
        perform public._game_cancel(h.match_id);  -- gives everybody the entry back
      end if;
    exception when others then raise warning 'chips recovery failed for match %: %', h.match_id, sqlerrm;
    end;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rooms and quick match with a stake (as before, plus the stake)
-- ---------------------------------------------------------------------------
create or replace function public._game_try_match(qid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q      public.game_matchmaking_queue;
  g      public.games;
  want   int;
  others uuid[];
  rid    uuid;
  host   uuid;
  r      public.game_rooms;
  seats  int;
begin
  select * into q from public.game_matchmaking_queue where id = qid;
  if not found or q.status <> 'waiting' then return q.room_id; end if;
  perform pg_advisory_xact_lock(hashtext('game_match:' || q.game_id));
  select * into q from public.game_matchmaking_queue where id = qid;
  if q.status <> 'waiting' then return q.room_id; end if;
  select * into g from public.games where id = q.game_id;
  -- A chip table is only for people who can pay its entry; some games need every chair (public.chip_games).
  seats := case when q.stake > 0 then (select c.seats from public.chip_games c where c.game_id = q.game_id) end;
  if q.stake > 0 and public._chips_refusal(q.user_id, q.game_id, q.stake) is not null then
    update public.game_matchmaking_queue set status = 'cancelled' where id = q.id;
    return null;
  end if;
  -- 1) An open quick-match room of this game with a free seat.
  for r in select * from public.game_rooms x
           where x.game_id = q.game_id and x.status = 'waiting' and x.visibility = 'public' and x.source = 'matchmaking' and x.stake = q.stake
             -- at a chip table people of about the same strength meet; the longer the wait, the wider the search
             and (q.stake = 0 or abs(public._game_skill(x.host_id, x.game_id) - q.skill) <= public._game_tolerance(extract(epoch from now() - least(q.queued_at, x.created_at))))
             and x.created_at > now() - interval '10 minutes' and not public.is_blocked_between(x.host_id, q.user_id)
             and (select count(*) from public.game_room_participants p where p.room_id = x.id and p.status = 'joined' and p.role = 'player') < x.max_players
             and not exists (select 1 from public.game_room_participants p where p.room_id = x.id and p.user_id = q.user_id and p.status = 'kicked')
           order by x.created_at limit 1 loop
    begin
      perform public._game_join(r.id, q.user_id, false, false);
      update public.game_room_participants set is_ready = true where room_id = r.id and user_id = q.user_id;
      update public.game_matchmaking_queue set status = 'matched', room_id = r.id, matched_at = now() where id = q.id;
      perform public._game_emit(r.id, 'lobby');
      return r.id;
    exception when sqlstate 'P0001' then
      null; -- could not join that one: try building a new room instead
    end;
  end loop;
  -- 2) Enough compatible people waiting: build a room for them.
  want := least(g.max_players, 4);
  select coalesce(array_agg(x.user_id order by x.queued_at), '{}'::uuid[]) into others from (
    select w.user_id, w.queued_at from public.game_matchmaking_queue w
    where w.game_id = q.game_id and w.status = 'waiting' and w.id <> q.id and w.stake = q.stake
      and (q.stake = 0 or public._chips_refusal(w.user_id, w.game_id, w.stake) is null)
      and abs(w.skill - q.skill) <= public._game_tolerance(extract(epoch from now() - least(w.queued_at, q.queued_at)))
      and not public.is_blocked_between(w.user_id, q.user_id)
    order by w.queued_at limit want - 1) x;
  if cardinality(others) + 1 < greatest(2, g.min_players) then return null; end if;
  host := others[1];
  insert into public.game_rooms (game_id, host_id, name, visibility, code, min_players, max_players, settings, source, stake)
  values (g.id, host, 'Quick match', 'public', public._game_code(), coalesce(seats, greatest(2, g.min_players)), coalesce(seats, g.max_players),
          public._game_settings(g.id, '{}'::jsonb), 'matchmaking', q.stake)
  returning id into rid;
  insert into public.game_room_participants (room_id, user_id, role, is_ready)
  select rid, u, 'player', true from unnest(others || q.user_id) u;
  update public.game_matchmaking_queue set status = 'matched', room_id = rid, matched_at = now()
   where status = 'waiting' and game_id = q.game_id and user_id = any (others || q.user_id);
  perform public._emit('inbox:' || u::text, 'game_matched', jsonb_build_object('room_id', rid)) from unnest(others || q.user_id) u;
  return rid;
end;
$function$;

create or replace function public._game_queue_json(q game_matchmaking_queue)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select case when q.id is null then null else jsonb_build_object('id', q.id, 'game_id', q.game_id, 'status', q.status, 'room_id', q.room_id,
    'queued_at', q.queued_at, 'skill', q.skill, 'stake', q.stake) end;
$function$;

create or replace function public._game_room_json(r game_rooms, viewer uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', r.id, 'game_id', r.game_id, 'name', r.name, 'visibility', r.visibility, 'status', r.status,
    'host', public._game_profile(r.host_id), 'host_id', r.host_id,
    'min_players', r.min_players, 'max_players', r.max_players, 'allow_spectators', r.allow_spectators,
    'settings', r.settings, 'source', r.source, 'stake', r.stake, 'created_at', r.created_at,
    'players', (select count(*) from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player'),
    -- The code is a join secret: only for people already in the room.
    'code', case when exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = viewer and p.status = 'joined') then r.code end,
    'venue_room_id', case when exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = viewer and p.status = 'joined') then r.venue_room_id end
  );
$function$;

create or replace function public._game_chat_invite(mid uuid, me uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  m       public.messages;
  r       public.game_rooms;
  players integer;
  st      text;
  mine    public.game_room_participants;
begin
  select * into m from public.messages x where x.id = mid;
  if not found or m.type <> 'game_invite' or m.deleted_at is not null or me is null or not public._can_read(m.conversation_id, me) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  select * into r from public.game_rooms x where x.id = public.try_uuid(m.metadata ->> 'room_id');
  if not found or m.sender_id is null or public.is_blocked_between(r.host_id, me) or public.is_blocked_between(m.sender_id, me) then
    return jsonb_build_object('message_id', m.id, 'state', 'unavailable', 'game_id', m.metadata ->> 'game_id');
  end if;
  select count(*) into players from public.game_room_participants p where p.room_id = r.id and p.status = 'joined' and p.role = 'player';
  select * into mine from public.game_room_participants p where p.room_id = r.id and p.user_id = me;
  st := case
    when mine.status = 'joined' then 'joined'
    when r.status = 'in_progress' then 'in_progress'
    when r.status <> 'waiting' then 'closed'
    when mine.status = 'kicked' then 'not_allowed'
    when not exists (select 1 from public.game_room_participants p where p.room_id = r.id and p.user_id = m.sender_id and p.status = 'joined') then 'expired'
    when not (r.visibility = 'public' or (r.visibility = 'friends' and public.are_friends(r.host_id, me)) or public.are_friends(m.sender_id, me)) then 'not_allowed'
    when players >= r.max_players then 'full'
    else 'open'
  end;
  return jsonb_build_object(
    'message_id', m.id, 'state', st, 'room_id', r.id, 'game_id', r.game_id, 'room_name', r.name, 'status', r.status,
    'players', players, 'max_players', r.max_players, 'stake', r.stake, 'sender', public._game_profile(m.sender_id));
end;
$function$;

create or replace function public.okey_record_game(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid := (p ->> 'id')::uuid;
  v_game jsonb := p -> 'settings' -> 'game';
  v_team boolean := (v_game ->> 'team')::boolean;
  v_complete boolean := (p ->> 'complete')::boolean;
  v_with_bots boolean;
  v_combo text := p ->> 'comboKey';
  s jsonb;
  h jsonb;
  v_seat int;
  v_won boolean;
  v_hands_played int;
  v_hands_won int;
  v_score int;
  v_people uuid[];
  v_rows jsonb;
  r record;
begin
  if v_id is null or v_game is null then raise exception 'okey_record_game: bad payload' using errcode = '22023'; end if;
  if exists (select 1 from public.okey_games where id = v_id) then return v_id; end if; -- idempotent: the server may retry
  select bool_or((x ->> 'isBot')::boolean) into v_with_bots from jsonb_array_elements(p -> 'seats') x;

  insert into public.okey_games (id, mode, team, fold, assisted, hands, combo_key, bot_fill, with_bots, complete, scores, winners, started_at, ended_at)
  values (v_id, v_game ->> 'mode', v_team, (v_game ->> 'fold')::boolean, (v_game ->> 'assisted')::boolean, (v_game ->> 'hands')::smallint, v_combo,
          nullif(p -> 'settings' ->> 'botFill', ''), coalesce(v_with_bots, false), v_complete,
          array(select jsonb_array_elements_text(p -> 'scores')::int),
          array(select jsonb_array_elements_text(p -> 'winners')::smallint),
          to_timestamp(((p ->> 'startedAt')::bigint) / 1000.0), to_timestamp(((p ->> 'endedAt')::bigint) / 1000.0));

  for h in select * from jsonb_array_elements(p -> 'hands') loop
    insert into public.okey_game_history (game_id, hand_no, finisher, kind, multiplier, deltas)
    values (v_id, (h ->> 'handNo')::smallint, nullif(h ->> 'finisher', '')::smallint, h ->> 'kind', (h ->> 'multiplier')::smallint,
            array(select jsonb_array_elements_text(h -> 'deltas')::int));
  end loop;

  for s in select * from jsonb_array_elements(p -> 'seats') loop
    v_seat := (s ->> 'seat')::int;
    v_score := (p -> 'scores' ->> v_seat)::int;
    v_won := v_complete and exists (select 1 from jsonb_array_elements_text(p -> 'winners') w where w::int = v_seat);
    insert into public.okey_game_players (game_id, seat, user_id, name, is_bot, bot_level, took_over, score, won)
    values (v_id, v_seat, nullif(s ->> 'userId', '')::uuid, left(s ->> 'name', 60), (s ->> 'isBot')::boolean, nullif(s ->> 'botLevel', ''),
            coalesce((s ->> 'tookOver')::boolean, false), v_score, v_won);
    -- statistics: only people, only finished games
    if v_complete and not (s ->> 'isBot')::boolean and nullif(s ->> 'userId', '') is not null
       and exists (select 1 from auth.users u where u.id = (s ->> 'userId')::uuid) then
      select count(*), count(*) filter (where
               (x ->> 'finisher') is not null and ((x ->> 'finisher')::int = v_seat or (v_team and ((x ->> 'finisher')::int % 2) = (v_seat % 2))))
        into v_hands_played, v_hands_won from jsonb_array_elements(p -> 'hands') x;
      insert into public.okey_player_stats as st (user_id, combo_key, with_bots, games, wins, hands_played, hands_won, score_total, last_played)
      values ((s ->> 'userId')::uuid, v_combo, coalesce(v_with_bots, false), 1, case when v_won then 1 else 0 end, v_hands_played, v_hands_won, v_score, now())
      on conflict (user_id, combo_key, with_bots) do update set
        games = st.games + 1, wins = st.wins + excluded.wins, hands_played = st.hands_played + excluded.hands_played,
        hands_won = st.hands_won + excluded.hands_won, score_total = st.score_total + excluded.score_total, last_played = now();
    end if;
  end loop;

  -- Chips and coins (docs/OKEY.md). Neither may ever cost the record itself: a failure is a warning, and the chips are given back later.
  -- `absent`: a computer was playing this chair when the game ended, i.e. the person left and did not come back.
  begin
    select jsonb_agg(jsonb_build_object('user_id', x->>'userId', 'left', coalesce((x->>'absent')::boolean, false),
             'win', exists (select 1 from jsonb_array_elements_text(p->'winners') w where w::int = (x->>'seat')::int),
             'score', (p->'scores'->>((x->>'seat')::int))::int, 'place', x->>'place'))
      into v_rows from (
        -- the winners first, then by the score: the lowest wins in 101, the highest in classic Okey
        select e || jsonb_build_object('place', rank() over (order by exists (select 1 from jsonb_array_elements_text(p->'winners') w where w = e->>'seat') desc,
                 case when v_team then 0 else (p->'scores'->>((e->>'seat')::int))::int * case when v_game->>'mode' = 'e101' then 1 else -1 end end)) as x
        from jsonb_array_elements(p->'seats') e) seats where nullif(x->>'userId', '') is not null;
    perform public._chips_settle(v_id, case when v_complete then coalesce(v_rows, '[]'::jsonb) else '[]'::jsonb end, v_team);
  exception when others then raise warning 'okey chips failed for %: %', v_id, sqlerrm;
  end;
  begin
    select coalesce(array_agg((x->>'userId')::uuid order by x->>'userId'), '{}'::uuid[]) into v_people
      from jsonb_array_elements(p->'seats') x where nullif(x->>'userId', '') is not null;
    if v_complete and not coalesce(v_with_bots, false) and cardinality(v_people) = 4 then
      for r in select (x->>'user_id')::uuid as uid, (x->>'win')::boolean as win, (x->>'left')::boolean as gone, (x->>'score')::int as score, (x->>'place')::int as place
               from jsonb_array_elements(v_rows) x order by 1 loop
        continue when r.gone or not exists (select 1 from auth.users u where u.id = r.uid);
        perform public._reward_book_session(r.uid, 'okey', v_id, 'game', 'finished', r.place, 4, r.win and jsonb_array_length(p->'winners') < 4, 0,
          (((p->>'endedAt')::bigint - (p->>'startedAt')::bigint) / 1000)::int, r.score,
          jsonb_build_object('outside', true, 'group', public._players_key(v_people),
            'friend_play', exists (select 1 from unnest(v_people) o where o <> r.uid and public.are_friends(r.uid, o))));
      end loop;
    end if;
  exception when others then raise warning 'okey reward failed for %: %', v_id, sqlerrm;
  end;
  return v_id;
end;
$function$;


create or replace function public._game_queue_enter(game text, entry integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := public._game_me();
  q   public.game_matchmaking_queue;
  why text;
begin
  perform public._check_rate('game_queue');
  if not exists (select 1 from public.games g where g.id = game and g.is_active) then raise exception 'unknown_game' using errcode = 'P0001'; end if;
  if entry > 0 then
    perform public._chips_recover(me, game);
    why := public._chips_refusal(me, game, entry);
    if why is not null then raise exception '%', why using errcode = 'P0001'; end if;
  end if;
  update public.game_matchmaking_queue set status = 'expired' where status = 'waiting' and queued_at < now() - interval '5 minutes';
  select * into q from public.game_matchmaking_queue where user_id = me and status = 'waiting';
  if found and (q.game_id <> game or q.stake <> entry) then
    update public.game_matchmaking_queue set status = 'cancelled' where id = q.id;
    q := null;
  end if;
  if q.id is null then
    perform public._game_check_active_rooms(me);
    insert into public.game_matchmaking_queue (user_id, game_id, skill, stake) values (me, game, public._game_skill(me, game), entry) returning * into q;
  end if;
  perform public._game_try_match(q.id);
  select * into q from public.game_matchmaking_queue where id = q.id;
  return public._game_queue_json(q);
end;
$$;

create or replace function public.game_queue_join(game text) returns jsonb
language sql security definer set search_path = '' as $$
  select public._game_queue_enter(game, 0);
$$;

-- Quick match at a chip table (0 = a friendly one).
create or replace function public.game_queue_join_table(game text, stake integer) returns jsonb
language sql security definer set search_path = '' as $$
  select public._game_queue_enter(game, greatest(0, coalesce(stake, 0)));
$$;

-- game_create_room with an entry. Where every chair must be a person's, the table has exactly that many.
create or replace function public.game_create_table(game text, room_name text, room_visibility text, max_people integer, room_settings jsonb, spectators boolean, stake integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  entry int := coalesce(stake, 0);
  seats int;
  why   text;
  rid   uuid;
begin
  if entry <= 0 then return public.game_create_room(game, room_name, room_visibility, max_people, null, coalesce(room_settings, '{}'::jsonb), coalesce(spectators, false)); end if;
  perform public._chips_recover(me, game);
  why := public._chips_refusal(me, game, entry);
  if why is not null then raise exception '%', why using errcode = 'P0001'; end if;
  select c.seats into seats from public.chip_games c where c.game_id = game;
  if coalesce(seats, max_people, 2) < 2 then raise exception 'invalid_player_count' using errcode = 'P0001'; end if;
  rid := public.game_create_room(game, room_name, room_visibility, coalesce(seats, max_people), seats, coalesce(room_settings, '{}'::jsonb), coalesce(spectators, false));
  update public.game_rooms r set stake = entry, min_players = greatest(2, r.min_players) where r.id = rid;
  return rid;
end;
$$;

-- ---------------------------------------------------------------------------
-- What a phone may ask
-- ---------------------------------------------------------------------------
-- My chips in one game: balance, what is on a table, the tables and which are open to me, the free chips, my last movements.
create or replace function public.chips_me(game text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  g     public.chip_games;
  w     public.chip_wallets;
  held  bigint;
  lvl   int;
  next  timestamptz;
begin
  perform public._check_rate('chips_read');
  select * into g from public.chip_games x where x.game_id = game and x.is_active;
  if not found then return null; end if;
  perform public._chips_recover(me, game);
  w := public._chip_wallet(me, game);
  select coalesce(sum(x.stake), 0) into held from public.chip_holds x where x.user_id = me and x.game_id = game and x.status = 'held';
  lvl := public._scope_level(me, game);
  next := w.last_free_at + make_interval(hours => public._setting('chips_free_hours'));
  return jsonb_build_object(
    'game_id', game, 'balance', w.balance, 'on_table', held, 'level', lvl, 'seats', g.seats, 'server_now', now(),
    'tables', (select coalesce(jsonb_agg(jsonb_build_object('stake', t.stake, 'min_level', t.min_level, 'refusal', public._chips_refusal(me, game, t.stake)) order by t.stake), '[]'::jsonb)
               from public.chip_tables t where t.game_id = game and t.is_active),
    'free', jsonb_build_object('amount', public._setting('chips_free_amount'), 'below', public._setting('chips_free_below'), 'hours', public._setting('chips_free_hours'),
              'low', w.balance + held < public._setting('chips_free_below'), 'next_at', case when next > now() then next end),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'delta', x.delta, 'kind', x.kind, 'at', x.created_at) order by x.id desc), '[]'::jsonb)
               from (select * from public.chip_transactions t where t.user_id = me and t.game_id = game order by t.id desc limit 20) x));
end;
$$;

create or replace function public.chips_claim_free(game text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._game_me();
  w    public.chip_wallets;
  held bigint;
begin
  perform public._check_rate('chips_free');
  if not exists (select 1 from public.chip_games x where x.game_id = game and x.is_active) then raise exception 'unknown_game' using errcode = 'P0001'; end if;
  perform public._chips_recover(me, game);
  w := public._chip_wallet(me, game);
  select coalesce(sum(x.stake), 0) into held from public.chip_holds x where x.user_id = me and x.game_id = game and x.status = 'held';
  if w.balance + held >= public._setting('chips_free_below') then raise exception 'chips_enough' using errcode = 'P0001'; end if;
  if w.last_free_at is not null and w.last_free_at + make_interval(hours => public._setting('chips_free_hours')) > now() then raise exception 'chips_wait' using errcode = 'P0001'; end if;
  update public.chip_wallets set last_free_at = now() where user_id = me and game_id = game;
  perform public._chip_apply(me, game, public._setting('chips_free_amount'), 'free', null, 'free:' || extract(epoch from now())::text);
  return public.chips_me(game);
end;
$$;

-- A waiting room: the entry, the pot, and who does not have the entry (never how much anybody has).
create or replace function public.chips_room(room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  r  public.game_rooms;
begin
  if not public._game_can_view(room, me) then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into r from public.game_rooms where id = room;
  if r.stake = 0 then return null; end if;
  return (select jsonb_build_object('stake', r.stake, 'pot', r.stake * count(*),
            'short', coalesce(jsonb_agg(p.user_id) filter (where r.status in ('waiting', 'completed') and public._chips_refusal(p.user_id, r.game_id, r.stake) = 'chips_short'), '[]'::jsonb))
          from public.game_room_participants p where p.room_id = room and p.status = 'joined' and p.role = 'player');
end;
$$;

-- A match: what everybody put in and got. For its players and for people who may see the room.
create or replace function public.chips_match(match uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  if not exists (select 1 from public.chip_holds x where x.match_id = match and x.user_id = me)
     and not exists (select 1 from public.game_sessions s where s.id = match and public._game_can_view(s.room_id, me)) then return null; end if;
  return (select case when count(*) = 0 then null else jsonb_build_object('stake', max(x.stake), 'pot', sum(x.stake),
            'status', case when bool_or(x.status = 'held') then 'held' when bool_and(x.status = 'refunded') then 'refunded' else 'settled' end,
            'players', jsonb_agg(jsonb_build_object('user_id', x.user_id, 'payout', x.payout, 'net', x.payout - x.stake) order by x.payout desc, x.user_id)) end
          from public.chip_holds x where x.match_id = match);
end;
$$;

-- ---------------------------------------------------------------------------
-- The Okey server (service role only; docs/OKEY.md). Its rooms live in its own memory, the chips live here.
-- ---------------------------------------------------------------------------
-- May this person sit at this table? null = yes, else the reason.
create or replace function public.okey_chips_refusal(uid uuid, entry integer) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public._chips_recover(uid, 'okey');
  return public._chips_refusal(uid, 'okey', entry);
end;
$$;

-- All four entries, or none: {ok} or {ok: false, short: [who]}. The same match a second time takes nothing.
create or replace function public.okey_chips_hold(match uuid, players uuid[], entry integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare why jsonb;
begin
  if exists (select 1 from public.chip_holds x where x.match_id = match and x.status = 'held') then return jsonb_build_object('ok', true); end if;
  -- a pot that was given back (or paid) is never put down again under the same number
  if exists (select 1 from public.chip_holds x where x.match_id = match) then return jsonb_build_object('ok', false, 'short', '[]'::jsonb); end if;
  if cardinality(players) <> 4 or (select count(distinct p) from unnest(players) p) <> 4 then raise exception 'not_enough_players' using errcode = 'P0001'; end if;
  begin
    perform public._chips_hold(match, 'okey', players, entry);
    return jsonb_build_object('ok', true);
  exception when sqlstate 'P0001' then
    select coalesce(jsonb_agg(p), '[]'::jsonb) into why from unnest(players) p where public._chips_refusal(p, 'okey', entry) is not null;
    return jsonb_build_object('ok', false, 'short', why);
  end;
end;
$$;

create or replace function public.okey_chips_refund(match uuid) returns void
language sql security definer set search_path = '' as $$
  select public._chips_refund(match) where exists (select 1 from public.chip_holds x where x.match_id = match and x.game_id = 'okey');
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['_chip_wallet(uuid,text)', '_chip_apply(uuid,text,bigint,text,uuid,text)', '_chips_refusal(uuid,text,integer)', '_chips_hold(uuid,text,uuid[],integer)',
      '_chips_refund(uuid)', '_chip_share(bigint,bigint,bigint)', '_chips_settle(uuid,jsonb,boolean)', '_chips_settle_session(uuid)', '_chips_seat()', '_chips_start()', '_chips_done()',
      '_chips_cancelled()', '_chips_recover(uuid,text)', '_game_queue_enter(text,integer)', 'game_queue_join_table(text,integer)',
      'game_create_table(text,text,text,integer,jsonb,boolean,integer)', 'chips_me(text)', 'chips_claim_free(text)', 'chips_room(uuid)', 'chips_match(uuid)',
      'okey_chips_refusal(uuid,integer)', 'okey_chips_hold(uuid,uuid[],integer)', 'okey_chips_refund(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['game_queue_join_table(text,integer)', 'game_create_table(text,text,text,integer,jsonb,boolean,integer)', 'chips_me(text)', 'chips_claim_free(text)',
      'chips_room(uuid)', 'chips_match(uuid)'] loop
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['okey_chips_refusal(uuid,integer)', 'okey_chips_hold(uuid,uuid[],integer)', 'okey_chips_refund(uuid)'] loop
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
