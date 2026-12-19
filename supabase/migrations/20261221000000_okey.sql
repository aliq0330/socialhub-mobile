-- Okey (classic + 101): results, history and statistics of games played on the Okey game server (server/okey, docs/OKEY.md).
--
-- The Okey server is authoritative: rooms, shuffling, hands, turns and every move live in its memory, and a copy of each running
-- table is kept in okey_room_snapshots so a restart does not lose it. Clients NEVER read or write the live game. What clients may
-- read is the finished record: games they played in, who sat where, the per-hand result and their own statistics.
-- All writes come from the server through okey_record_game() (service_role only). Nothing here touches XP, coins or the reward
-- tables of other games: Okey statistics are separate (RULES.md J.10).

-- ============================================================ finished games
create table if not exists public.okey_games (
  id          uuid primary key,
  mode        text    not null check (mode in ('classic', 'e101')),
  team        boolean not null,
  fold        boolean not null,
  assisted    boolean not null,
  hands       smallint not null check (hands between 1 and 9),
  combo_key   text    not null check (char_length(combo_key) between 5 and 40),
  bot_fill    text    check (bot_fill in ('easy', 'medium', 'hard')),
  with_bots   boolean not null,
  complete    boolean not null,
  scores      integer[] not null check (array_length(scores, 1) = 4),
  winners     smallint[] not null default '{}',
  started_at  timestamptz not null,
  ended_at    timestamptz not null,
  check (not (mode = 'classic' and fold)),
  check (ended_at >= started_at)
);
comment on table public.okey_games is 'One row per finished (or abandoned) Okey game. Written only by okey_record_game().';
create index if not exists okey_games_ended_idx on public.okey_games (ended_at desc);

create table if not exists public.okey_game_players (
  game_id   uuid not null references public.okey_games (id) on delete cascade,
  seat      smallint not null check (seat between 0 and 3),
  user_id   uuid references auth.users (id) on delete set null,
  name      text not null check (char_length(name) between 1 and 60),
  is_bot    boolean not null,
  bot_level text check (bot_level in ('easy', 'medium', 'hard')),
  took_over boolean not null default false,
  score     integer not null,
  won       boolean not null default false,
  primary key (game_id, seat),
  check (is_bot = (user_id is null))
);
comment on table public.okey_game_players is 'Who sat where in a finished game. took_over = a bot played this person''s seat for part of the game.';
create index if not exists okey_game_players_user_idx on public.okey_game_players (user_id, game_id);

create table if not exists public.okey_game_history (
  game_id    uuid not null references public.okey_games (id) on delete cascade,
  hand_no    smallint not null check (hand_no between 1 and 9),
  finisher   smallint check (finisher between 0 and 3),
  kind       text not null check (kind in ('normal', 'okey', 'pairs', 'okey_pairs', 'draw')),
  multiplier smallint not null check (multiplier between 1 and 4),
  deltas     integer[] not null check (array_length(deltas, 1) = 4),
  primary key (game_id, hand_no)
);
comment on table public.okey_game_history is 'Result of every hand of a finished game (no tiles are stored).';

-- Every accepted move, in order, with who played it (a person, a bot that took the seat, or the clock). Server-only: no client policy.
create table if not exists public.okey_game_events (
  game_id uuid not null references public.okey_games (id) on delete cascade,
  seq     integer not null check (seq >= 0),
  hand_no smallint not null,
  seat    smallint not null check (seat between 0 and 3),
  actor   text not null check (actor in ('human', 'bot', 'timeout')),
  action  jsonb not null,
  at      timestamptz not null,
  primary key (game_id, seq)
);
comment on table public.okey_game_events is 'Move log of a finished game, for dispute review. No client access; staff read it with the service key.';

-- Running tables, so that a server restart can restore them. HOLDS EVERY PLAYER'S TILES: no client access at all.
create table if not exists public.okey_room_snapshots (
  room_id    text primary key check (char_length(room_id) between 1 and 80),
  state      jsonb not null,
  updated_at timestamptz not null default now()
);
comment on table public.okey_room_snapshots is 'Secret: the full state of a running table, including hidden hands. Read and written only by the Okey server (service_role).';

-- ============================================================ statistics
create table if not exists public.okey_player_stats (
  user_id      uuid not null references auth.users (id) on delete cascade,
  combo_key    text not null check (char_length(combo_key) between 5 and 40),
  with_bots    boolean not null,
  games        integer not null default 0 check (games >= 0),
  wins         integer not null default 0 check (wins >= 0),
  hands_played integer not null default 0 check (hands_played >= 0),
  hands_won    integer not null default 0 check (hands_won >= 0),
  score_total  integer not null default 0,
  last_played  timestamptz,
  primary key (user_id, combo_key, with_bots),
  check (wins <= games and hands_won <= hands_played)
);
comment on table public.okey_player_stats is 'Okey statistics per person, per table kind (mode/team/fold/help) and per "against bots or not". Separate from XP and every other game.';

-- ============================================================ security
alter table public.okey_games          enable row level security;
alter table public.okey_game_players   enable row level security;
alter table public.okey_game_history   enable row level security;
alter table public.okey_game_events    enable row level security;
alter table public.okey_room_snapshots enable row level security;
alter table public.okey_player_stats   enable row level security;

revoke all on public.okey_games, public.okey_game_players, public.okey_game_history, public.okey_game_events,
  public.okey_room_snapshots, public.okey_player_stats from anon, authenticated;

create or replace function public.okey_in_game(p_game uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.okey_game_players p where p.game_id = p_game and p.user_id = (select auth.uid()));
$$;
revoke all on function public.okey_in_game(uuid) from public, anon;
grant execute on function public.okey_in_game(uuid) to authenticated;

grant select on public.okey_games, public.okey_game_players, public.okey_game_history, public.okey_player_stats to authenticated;

drop policy if exists okey_games_participants on public.okey_games;
create policy okey_games_participants on public.okey_games for select to authenticated using (public.okey_in_game(id));
drop policy if exists okey_players_participants on public.okey_game_players;
create policy okey_players_participants on public.okey_game_players for select to authenticated using (public.okey_in_game(game_id));
drop policy if exists okey_history_participants on public.okey_game_history;
create policy okey_history_participants on public.okey_game_history for select to authenticated using (public.okey_in_game(game_id));
drop policy if exists okey_stats_own on public.okey_player_stats;
create policy okey_stats_own on public.okey_player_stats for select to authenticated using (user_id = (select auth.uid()));
-- okey_game_events and okey_room_snapshots have RLS on and no policy and no grant: only service_role (which bypasses RLS) can use them.

-- ============================================================ writing a finished game (server only)
-- p = { id, settings: { game: {mode,team,fold,assisted,hands}, botFill }, comboKey, startedAt, endedAt (ms), complete,
--       seats: [{seat,userId,name,isBot,botLevel,tookOver}], scores: [4], winners: [seat], hands: [{handNo,finisher,kind,multiplier,deltas}] }
create or replace function public.okey_record_game(p jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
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
  return v_id;
end;
$$;
revoke all on function public.okey_record_game(jsonb) from public, anon, authenticated;
grant execute on function public.okey_record_game(jsonb) to service_role;

-- ============================================================ reading (clients)
-- Own statistics, per table kind, plus a total. Win rate is computed by the client from games/wins.
create or replace function public.okey_my_stats()
returns table (combo_key text, with_bots boolean, games integer, wins integer, hands_played integer, hands_won integer, score_total integer, last_played timestamptz)
language sql stable security invoker set search_path = '' as $$
  select s.combo_key, s.with_bots, s.games, s.wins, s.hands_played, s.hands_won, s.score_total, s.last_played
    from public.okey_player_stats s where s.user_id = (select auth.uid()) order by s.last_played desc nulls last;
$$;
grant execute on function public.okey_my_stats() to authenticated;

-- Public totals of any user for their profile (games, wins, hands): numbers only, no table details, nothing about who they played with.
create or replace function public.okey_user_summary(p_user uuid)
returns table (games integer, wins integer, hands_played integer, hands_won integer)
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(s.games), 0)::int, coalesce(sum(s.wins), 0)::int, coalesce(sum(s.hands_played), 0)::int, coalesce(sum(s.hands_won), 0)::int
    from public.okey_player_stats s
   where s.user_id = p_user and (select auth.uid()) is not null
     and not exists (select 1 from public.user_blocks b where (b.blocker_id = p_user and b.blocked_id = (select auth.uid())) or (b.blocker_id = (select auth.uid()) and b.blocked_id = p_user));
$$;
revoke all on function public.okey_user_summary(uuid) from public, anon;
grant execute on function public.okey_user_summary(uuid) to authenticated;

-- My recent games with all four players (names are the names used at the table).
create or replace function public.okey_my_history(p_limit integer default 20, p_before timestamptz default null)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(g order by (g ->> 'endedAt') desc), '[]'::jsonb) from (
    select jsonb_build_object(
             'id', ga.id, 'mode', ga.mode, 'team', ga.team, 'fold', ga.fold, 'assisted', ga.assisted, 'hands', ga.hands, 'comboKey', ga.combo_key,
             'withBots', ga.with_bots, 'complete', ga.complete, 'scores', ga.scores, 'winners', ga.winners, 'endedAt', ga.ended_at,
             'players', (select jsonb_agg(jsonb_build_object('seat', p.seat, 'userId', p.user_id, 'name', p.name, 'isBot', p.is_bot, 'botLevel', p.bot_level, 'tookOver', p.took_over, 'score', p.score, 'won', p.won) order by p.seat)
                           from public.okey_game_players p where p.game_id = ga.id),
             'results', (select jsonb_agg(jsonb_build_object('handNo', h.hand_no, 'finisher', h.finisher, 'kind', h.kind, 'multiplier', h.multiplier, 'deltas', h.deltas) order by h.hand_no)
                           from public.okey_game_history h where h.game_id = ga.id)) as g
      from public.okey_games ga
     where public.okey_in_game(ga.id) and (p_before is null or ga.ended_at < p_before)
     order by ga.ended_at desc limit least(greatest(coalesce(p_limit, 20), 1), 50)
  ) t;
$$;
grant execute on function public.okey_my_history(integer, timestamptz) to authenticated;
