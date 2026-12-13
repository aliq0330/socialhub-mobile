-- SocialHub phase 8: advanced progression, game-specific economy and reward ecosystem.
-- docs/PHASE-8-ECONOMY.md (design, tables, rules, what is and is not verified).
--
-- One shared engine, many isolated games:
--  * GLOBAL progress (global XP, global level, ONE coin wallet) and GAME progress (XP, level, stats, inventory, achievements, boards of ONE
--    game_id) are different rows. A reward of game X writes game XP of X only; the global XP/coins it also gives are explicit, separate
--    ledger rows. Nothing of game X is ever read to decide something of game Y (every table below is keyed by game_id).
--  * Every amount comes from a result the SERVER itself wrote (game_results / the racing session). Rewards, missions, achievements, login
--    days, purchases and gifts are booked ONLY by SECURITY DEFINER functions under a per-user lock (the wallet row). A phone sends ids and
--    request ids, never amounts. Every ledger row carries an idempotency key, so a repeat can never pay or charge twice.
--  * Reward numbers are DATA (game_reward_configs, versioned; reward_multipliers; economy_settings), not code. A config change is a new
--    version row for ONE game; every booked reward records the version it used.
--  * `game_id = 'global'` is the platform scope (economy_scopes); every game in `games` gets its own scope automatically.
--  * Supersedes (does not drop) the phase-6 tables reward_items / reward_unlocks and the single-currency columns of reward_profiles:
--    reward_profiles stays as the GLOBAL progress row (xp, play streak); coins live in `wallets`. The old functions rewards_me() and
--    rewards_unlock() stay (same JSON keys / error codes), now answered from the new tables.
-- Idempotent: safe to run twice. Rollback: supabase/rollback/20261218000000_economy_phase8.down.sql.
-- Depends on 20261217000000_game_rewards.sql.

insert into public.chat_limits (action, max_count, window_seconds, note) values
  ('economy_claim',   30, 60, 'claiming missions / daily login per user per minute'),
  ('store_purchase',  20, 60, 'store purchases per user per minute'),
  ('inventory_equip', 60, 60, 'equip / unequip / showcase changes per user per minute'),
  ('gift_send',       10, 60, 'gifts sent per user per minute'),
  ('economy_read',   120, 60, 'heavy economy reads (boards, career) per user per minute')
on conflict (action) do nothing;

-- ---------------------------------------------------------------------------
-- Scopes: 'global' + one per game (so game_id columns are real foreign keys)
-- ---------------------------------------------------------------------------

create table if not exists public.economy_scopes (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{1,30}$')
);
comment on table public.economy_scopes is 'Where progress, items, missions, achievements, seasons and boards live: ''global'' or a game id. Filled from games by a trigger.';
insert into public.economy_scopes (id) values ('global') on conflict do nothing;
insert into public.economy_scopes (id) select g.id from public.games g on conflict do nothing;

create or replace function public._economy_scope_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.economy_scopes (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists games_economy_scope on public.games;
create trigger games_economy_scope after insert on public.games for each row execute function public._economy_scope_sync();

create table if not exists public.economy_settings (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{2,40}$'),
  int_value  integer not null,
  note       text
);
comment on table public.economy_settings is 'Platform-wide economy limits. Edited with SQL only (service role).';
insert into public.economy_settings (key, int_value, note) values
  ('global_daily_xp_cap',   8000, 'most GLOBAL XP booked from game results per user and day (all games together)'),
  ('global_daily_coin_cap', 3000, 'most coins booked from game results per user and day (all games together)'),
  ('login_grace_days',         1, 'missed days the daily-login streak survives (0 = a missed day resets it)'),
  ('max_multiplier_x100',    500, 'upper bound of the product of all active event multipliers (percent)'),
  ('gift_daily_max',          20, 'gifts one user may send per day'),
  ('showcase_slots',           8, 'items on the profile showcase')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Reward configuration (versioned, per game) and event multipliers
-- ---------------------------------------------------------------------------

create table if not exists public.game_reward_configs (
  game_id            text not null references public.economy_scopes (id) on delete cascade check (game_id <> 'global'),
  version            integer not null check (version >= 1),
  is_active          boolean not null default false,
  eligible           boolean not null default true,
  participation_xp   integer not null default 0 check (participation_xp between 0 and 10000),
  win_xp             integer not null default 0 check (win_xp between 0 and 10000),
  rank_xp            integer not null default 0 check (rank_xp between 0 and 10000),
  unit_xp            integer not null default 0 check (unit_xp between 0 and 10000),
  first_day_xp       integer not null default 0 check (first_day_xp between 0 and 10000),
  dnf_xp             integer not null default 0 check (dnf_xp between 0 and 10000),
  coin_participation integer not null default 0 check (coin_participation between 0 and 10000),
  coin_win           integer not null default 0 check (coin_win between 0 and 10000),
  coin_rank          integer not null default 0 check (coin_rank between 0 and 10000),
  min_players        integer not null default 2 check (min_players between 1 and 64),
  min_play_seconds   integer not null default 15 check (min_play_seconds between 0 and 3600),
  daily_reward_cap   integer check (daily_reward_cap is null or daily_reward_cap between 1 and 1000),
  daily_xp_cap       integer check (daily_xp_cap is null or daily_xp_cap between 1 and 1000000),
  daily_coin_cap     integer check (daily_coin_cap is null or daily_coin_cap between 1 and 1000000),
  global_xp_percent  integer not null default 100 check (global_xp_percent between 0 and 200),
  level_base         integer not null default 50 check (level_base between 10 and 1000),
  level_cap          integer not null default 99 check (level_cap between 2 and 200),
  note               text,
  created_at         timestamptz not null default now(),
  primary key (game_id, version)
);
comment on table public.game_reward_configs is 'Reward policy of ONE game, versioned. XP: participation + rank_xp per player behind + unit_xp per unit (laps) + win + first game of the day (dnf pays dnf_xp). Coins likewise. Level L needs level_base * L * (L-1) game XP. Change = new version row; booked rewards store the version.';
create unique index if not exists game_reward_configs_active_idx on public.game_reward_configs (game_id) where is_active;

create table if not exists public.reward_multipliers (
  id        bigint generated always as identity primary key,
  game_id   text not null references public.economy_scopes (id) on delete cascade,
  label     text not null check (char_length(label) between 1 and 60),
  xp_x100   integer not null default 100 check (xp_x100 between 50 and 500),
  coin_x100 integer not null default 100 check (coin_x100 between 50 and 500),
  starts_at timestamptz not null,
  ends_at   timestamptz not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
comment on table public.reward_multipliers is 'Event-specific reward multipliers (percent). game_id ''global'' applies to every game; otherwise to that game only.';
create index if not exists reward_multipliers_window_idx on public.reward_multipliers (game_id, starts_at, ends_at) where is_active;

-- ---------------------------------------------------------------------------
-- Game progress (one row per user AND game) and the global progress row (reward_profiles, extended)
-- ---------------------------------------------------------------------------

create table if not exists public.game_player_progress (
  user_id          uuid not null references auth.users (id) on delete cascade,
  game_id          text not null references public.economy_scopes (id) on delete cascade check (game_id <> 'global'),
  xp               integer not null default 0 check (xp >= 0),
  level            integer not null default 1 check (level >= 1),
  games_played     integer not null default 0 check (games_played >= 0),
  wins             integer not null default 0 check (wins >= 0),
  podiums          integer not null default 0 check (podiums >= 0),
  win_streak       integer not null default 0 check (win_streak >= 0),
  best_win_streak  integer not null default 0 check (best_win_streak >= 0),
  best_score       integer,
  last_played_at   timestamptz,
  updated_at       timestamptz not null default now(),
  primary key (user_id, game_id)
);
comment on table public.game_player_progress is 'XP, level and statistics of ONE user in ONE game. Written only by the reward engine; never mixed with another game.';
create index if not exists game_player_progress_xp_idx on public.game_player_progress (game_id, xp desc, user_id);
create index if not exists game_player_progress_wins_idx on public.game_player_progress (game_id, wins desc, user_id);

comment on table public.reward_profiles is 'GLOBAL progress per user (xp = global XP, play streak). Phase 8: coins moved to wallets (column kept, frozen); per-game counters moved to game_player_progress (columns kept, frozen). Written only by the reward engine.';

-- ---------------------------------------------------------------------------
-- Ledgers: wallet (coins) and XP, with idempotency keys
-- ---------------------------------------------------------------------------

create table if not exists public.wallets (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  balance      bigint not null default 0 check (balance >= 0),
  total_earned bigint not null default 0 check (total_earned >= 0),
  total_spent  bigint not null default 0 check (total_spent >= 0),
  earned_play  bigint not null default 0 check (earned_play >= 0),
  updated_at   timestamptz not null default now()
);
comment on table public.wallets is 'The one coin wallet of a user. Balance changes only through _wallet_apply (ledger row first). earned_play = coins earned by playing (rewards, missions, login, achievements, season, events): the only number leaderboards use, so spending, gifts or admin changes cannot move a ranking.';

create table if not exists public.wallet_transactions (
  id              bigint generated always as identity primary key,
  user_id         uuid not null references auth.users (id) on delete cascade,
  amount          integer not null check (amount <> 0 and amount between -1000000 and 1000000),
  balance_after   bigint not null check (balance_after >= 0),
  type            text not null check (type in ('game_reward', 'mission_reward', 'daily_login', 'achievement_reward', 'store_purchase', 'gift',
                                                 'event_reward', 'season_reward', 'admin_adjustment')),
  source_game_id  text references public.economy_scopes (id),
  idempotency_key text not null check (char_length(idempotency_key) between 1 and 200),
  day             date not null default ((now() at time zone 'Europe/Istanbul')::date),
  detail          jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
comment on table public.wallet_transactions is 'Coin ledger. Immutable. source_game_id says which game a coin came from / was spent in.';
create index if not exists wallet_transactions_user_idx on public.wallet_transactions (user_id, id desc);
create index if not exists wallet_transactions_day_idx on public.wallet_transactions (user_id, day, type);

create table if not exists public.xp_transactions (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references auth.users (id) on delete cascade,
  game_id        text not null references public.economy_scopes (id),
  source_game_id text references public.economy_scopes (id),
  amount         integer not null check (amount > 0 and amount <= 1000000),
  source_type    text not null check (source_type in ('game_reward', 'mission_reward', 'daily_login', 'achievement_reward', 'event_reward',
                                                       'season_reward', 'admin_adjustment', 'legacy')),
  event_ref      text not null check (char_length(event_ref) between 1 and 200),
  config_version integer,
  day            date not null default ((now() at time zone 'Europe/Istanbul')::date),
  created_at     timestamptz not null default now(),
  unique (user_id, game_id, source_type, event_ref)
);
comment on table public.xp_transactions is 'XP ledger. game_id = where the XP LANDED (''global'' or one game); source_game_id = which game produced it. Immutable. unique(user, scope, source_type, event_ref) = one reward per event and user.';
create index if not exists xp_transactions_user_idx on public.xp_transactions (user_id, game_id, day);

-- The per-session reward header (existing table): which game, which config version, global XP.
alter table public.reward_events add column if not exists game_id text references public.economy_scopes (id);
alter table public.reward_events add column if not exists config_version integer;
alter table public.reward_events add column if not exists global_xp integer not null default 0 check (global_xp >= 0);
create index if not exists reward_events_game_day_idx on public.reward_events (user_id, game_id, day);

create table if not exists public.economy_flags (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  game_id    text references public.economy_scopes (id),
  kind       text not null check (kind in ('daily_cap_reached', 'global_cap_reached', 'big_reward')),
  detail     jsonb not null default '{}'::jsonb,
  day        date not null default ((now() at time zone 'Europe/Istanbul')::date),
  created_at timestamptz not null default now(),
  unique (user_id, game_id, kind, day)
);
comment on table public.economy_flags is 'Unusual earning noticed by the engine (a daily cap reached, a very large reward). For the owner to read with SQL; never shown to the player.';

-- ---------------------------------------------------------------------------
-- Items, categories, unlock rules, inventory, equipped, store, purchases
-- ---------------------------------------------------------------------------

create table if not exists public.game_item_categories (
  id          text primary key check (id ~ '^[a-z][a-z0-9_]{2,40}$'),
  game_id     text not null references public.economy_scopes (id) on delete cascade,
  slot        text not null check (slot ~ '^[a-z][a-z0-9_]{1,20}$'),
  global_slot text check (global_slot in ('title', 'badge', 'frame')),
  sort_order  integer not null default 0
);
comment on table public.game_item_categories is 'Item categories of a scope (racing_vehicle, racing_paint, global_frame, ...). slot = what it is equipped into inside its game; global_slot = the profile slot it may take when the item is profile-compatible.';

create table if not exists public.game_items (
  id               text primary key check (id ~ '^[a-z][a-z0-9_]{2,60}$'),
  game_id          text not null references public.economy_scopes (id) on delete cascade,
  category_id      text not null references public.game_item_categories (id),
  rarity           text not null default 'common' check (rarity in ('common', 'rare', 'epic', 'legendary')),
  usage_scope      text not null default 'game_only' check (usage_scope in ('game_only', 'socialhub_global', 'multi_context')),
  contexts         text[] not null default '{game}' check (contexts <@ array['game', 'profile', 'venue', 'avatar', 'chat']::text[]),
  duplicate_policy text not null default 'deny' check (duplicate_policy in ('deny', 'coins')),
  duplicate_coins  integer not null default 0 check (duplicate_coins between 0 and 100000),
  meta             jsonb not null default '{}'::jsonb check (jsonb_typeof(meta) = 'object'),
  sort_order       integer not null default 0,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  -- a game-only item lists nothing but its game; a compatible item names every place it can be used
  check (usage_scope <> 'game_only' or contexts <@ array['game']::text[]),
  check (usage_scope = 'game_only' or cardinality(contexts) >= 1)
);
comment on table public.game_items is 'Every item of every game (and of the platform). usage_scope game_only | socialhub_global | multi_context; contexts name where it works (game, profile, venue, avatar, chat). duplicate_policy: deny, or pay duplicate_coins when the user already owns it.';
create index if not exists game_items_game_idx on public.game_items (game_id, category_id, sort_order);

create table if not exists public.game_unlock_rules (
  id         bigint generated always as identity primary key,
  item_id    text not null references public.game_items (id) on delete cascade,
  kind       text not null check (kind in ('starter', 'level', 'wins', 'achievement', 'mission', 'event', 'coin', 'collection')),
  level      integer check (level between 1 and 200),
  wins       integer check (wins >= 1),
  ref        text,
  price_coins integer check (price_coins between 0 and 1000000),
  min_level  integer not null default 1 check (min_level between 1 and 200),
  collection text[],
  note       text,
  check (case kind
           when 'starter' then true
           when 'level' then level is not null
           when 'wins' then wins is not null
           when 'achievement' then ref is not null
           when 'mission' then ref is not null
           when 'event' then ref is not null
           when 'coin' then price_coins is not null
           when 'collection' then collection is not null and cardinality(collection) >= 1
         end)
);
comment on table public.game_unlock_rules is 'How an item can be got. Several rules per item = several ways (any one is enough). level/wins are measured in the ITEM''S OWN game (or the global level for global items). coin = bought in the store; event = granted by the service role; the rest unlock by themselves.';
create unique index if not exists game_unlock_rules_once_idx on public.game_unlock_rules (item_id, kind, coalesce(ref, ''));
create index if not exists game_unlock_rules_item_idx on public.game_unlock_rules (item_id);

create table if not exists public.game_item_ownership (
  user_id     uuid not null references auth.users (id) on delete cascade,
  item_id     text not null references public.game_items (id) on delete cascade,
  game_id     text not null references public.economy_scopes (id),
  source      text not null check (source in ('starter', 'level', 'wins', 'achievement', 'mission', 'event', 'collection', 'purchase', 'gift', 'migration')),
  source_ref  text,
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
comment on table public.game_item_ownership is 'Inventory: what each user owns (one row per user and item: an item is never owned twice). game_id = the item''s game, so a game''s inventory is a filter, not a mix.';
create index if not exists game_item_ownership_game_idx on public.game_item_ownership (user_id, game_id);

create table if not exists public.game_equipped_items (
  user_id    uuid not null references auth.users (id) on delete cascade,
  game_id    text not null references public.economy_scopes (id),
  slot       text not null,
  item_id    text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id, slot),
  foreign key (user_id, item_id) references public.game_item_ownership (user_id, item_id) on delete cascade
);
comment on table public.game_equipped_items is 'What is worn/active per user, scope and slot. The composite foreign key means only an OWNED item can be equipped. game_id ''global'' = profile slots (title, badge, frame).';

create table if not exists public.game_item_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null references public.game_items (id) on delete cascade,
  game_id text not null references public.economy_scopes (id),
  games   integer not null default 0 check (games >= 0),
  wins    integer not null default 0 check (wins >= 0),
  primary key (user_id, item_id)
);
comment on table public.game_item_usage is 'Games and wins played with an item (a racing car). Feeds "win 20 races with one car".';

create table if not exists public.game_store_products (
  item_id         text primary key references public.game_items (id) on delete cascade,
  is_active       boolean not null default true,
  featured        boolean not null default false,
  available_from  timestamptz,
  available_until timestamptz,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now()
);
comment on table public.game_store_products is 'What a store lists. The store is the item''s game (game_id ''global'' = the global store); the price is the item''s coin rule.';

create table if not exists public.store_purchases (
  user_id    uuid not null references auth.users (id) on delete cascade,
  request_id uuid not null,
  item_id    text not null references public.game_items (id),
  game_id    text not null references public.economy_scopes (id),
  price      integer not null check (price >= 0),
  created_at timestamptz not null default now(),
  primary key (user_id, request_id),
  unique (user_id, item_id)
);
comment on table public.store_purchases is 'Purchase history. request_id is the client''s idempotency key: the same request again returns the first result; unique(user, item) means no second purchase of one item.';

-- ---------------------------------------------------------------------------
-- Missions and achievements
-- ---------------------------------------------------------------------------

create table if not exists public.missions (
  id           text primary key check (id ~ '^[a-z][a-z0-9_]{2,60}$'),
  game_id      text not null references public.economy_scopes (id) on delete cascade,
  kind         text not null check (kind in ('games_played', 'wins', 'xp_earned', 'distinct_games', 'friend_play', 'event_join', 'login')),
  period       text not null check (period in ('daily', 'weekly', 'once', 'event')),
  target       integer not null check (target between 1 and 100000),
  item_filter  text references public.game_items (id),
  starts_at    timestamptz,
  ends_at      timestamptz,
  reward_xp    integer not null default 0 check (reward_xp between 0 and 100000),
  reward_coins integer not null default 0 check (reward_coins between 0 and 100000),
  reward_item  text references public.game_items (id),
  sort_order   integer not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check (period <> 'event' or (starts_at is not null and ends_at is not null))
);
comment on table public.missions is 'Configurable missions (daily, weekly, once, event window) of a scope. kind = what is counted; item_filter = only count games played with that item.';
create index if not exists missions_scope_idx on public.missions (game_id, period) where is_active;

create table if not exists public.user_mission_progress (
  user_id      uuid not null references auth.users (id) on delete cascade,
  mission_id   text not null references public.missions (id) on delete cascade,
  period_key   text not null,
  progress     integer not null default 0 check (progress >= 0),
  completed_at timestamptz,
  claimed_at   timestamptz,
  updated_at   timestamptz not null default now(),
  primary key (user_id, mission_id, period_key)
);
comment on table public.user_mission_progress is 'Progress per user, mission and period (day, ISO week, once, event). claimed_at set once = the reward was given once.';
create index if not exists user_mission_progress_idx on public.user_mission_progress (user_id, period_key);

create table if not exists public.achievements (
  id           text primary key check (id ~ '^[a-z][a-z0-9_]{2,60}$'),
  game_id      text not null references public.economy_scopes (id) on delete cascade,
  metric       text not null check (metric in ('games_played', 'wins', 'podiums', 'win_streak', 'level', 'play_streak', 'login_streak',
                                               'distinct_games', 'category_owned', 'item_wins', 'xp_total')),
  metric_ref   text,
  goal         integer not null check (goal between 1 and 1000000),
  rarity       text not null default 'common' check (rarity in ('common', 'rare', 'epic', 'legendary')),
  icon         text not null default 'trophy-outline' check (char_length(icon) between 1 and 60),
  reward_xp    integer not null default 0 check (reward_xp between 0 and 100000),
  reward_coins integer not null default 0 check (reward_coins between 0 and 100000),
  reward_item  text references public.game_items (id),
  sort_order   integer not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);
comment on table public.achievements is 'Achievements of a scope (global or one game). Titles/descriptions are translated by id on the device. metric_ref: category id (category_owned) or item id (item_wins).';
create index if not exists achievements_scope_idx on public.achievements (game_id) where is_active;

create table if not exists public.user_achievements (
  user_id     uuid not null references auth.users (id) on delete cascade,
  achievement_id text not null references public.achievements (id) on delete cascade,
  progress    integer not null default 0 check (progress >= 0),
  unlocked_at timestamptz,
  primary key (user_id, achievement_id)
);
comment on table public.user_achievements is 'Progress and unlock date. unlocked_at is set once; the reward is booked in the same step (idempotency keys on the ledgers).';
create index if not exists user_achievements_user_idx on public.user_achievements (user_id) where unlocked_at is not null;

-- ---------------------------------------------------------------------------
-- Daily login
-- ---------------------------------------------------------------------------

create table if not exists public.daily_login_rewards (
  day_index  integer primary key check (day_index between 1 and 7),
  coins      integer not null default 0 check (coins between 0 and 100000),
  xp         integer not null default 0 check (xp between 0 and 100000),
  item_id    text references public.game_items (id)
);
comment on table public.daily_login_rewards is 'The 7-day login cycle (day 7 = the weekly special). Global scope only.';

create table if not exists public.daily_login_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  last_day   date,
  streak     integer not null default 0 check (streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  total_days integer not null default 0 check (total_days >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_login_claims (
  user_id    uuid not null references auth.users (id) on delete cascade,
  day        date not null,
  streak     integer not null,
  day_index  integer not null,
  coins      integer not null default 0,
  xp         integer not null default 0,
  item_id    text,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
comment on table public.daily_login_claims is 'One row per claimed day (platform day = midnight Europe/Istanbul, server clock). Reward history and the calendar.';

-- ---------------------------------------------------------------------------
-- Weekly progress, seasons
-- ---------------------------------------------------------------------------

create table if not exists public.weekly_progress (
  user_id      uuid not null references auth.users (id) on delete cascade,
  game_id      text not null references public.economy_scopes (id),
  week_key     text not null check (week_key ~ '^[0-9]{4}-W[0-9]{2}$'),
  xp           integer not null default 0 check (xp >= 0),
  wins         integer not null default 0 check (wins >= 0),
  games        integer not null default 0 check (games >= 0),
  coins_earned integer not null default 0 check (coins_earned >= 0),
  primary key (user_id, game_id, week_key)
);
create index if not exists weekly_progress_xp_idx on public.weekly_progress (game_id, week_key, xp desc, user_id);
create index if not exists weekly_progress_wins_idx on public.weekly_progress (game_id, week_key, wins desc, user_id);
create index if not exists weekly_progress_coins_idx on public.weekly_progress (game_id, week_key, coins_earned desc, user_id);

create table if not exists public.seasons (
  id         text primary key check (id ~ '^[a-z][a-z0-9_]{2,40}$'),
  game_id    text not null references public.economy_scopes (id) on delete cascade,
  number     integer not null check (number >= 1),
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  status     text not null default 'upcoming' check (status in ('upcoming', 'active', 'ended')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  unique (game_id, number)
);
comment on table public.seasons is 'Global or per-game seasons. upcoming -> active (lazily, when starts_at passed and none is active) -> ended (lazily, when ends_at passed; the ranking is archived, items are kept).';
create unique index if not exists seasons_one_active_idx on public.seasons (game_id) where status = 'active';

create table if not exists public.season_progress (
  user_id      uuid not null references auth.users (id) on delete cascade,
  season_id    text not null references public.seasons (id) on delete cascade,
  game_id      text not null references public.economy_scopes (id),
  xp           integer not null default 0 check (xp >= 0),
  wins         integer not null default 0 check (wins >= 0),
  games        integer not null default 0 check (games >= 0),
  coins_earned integer not null default 0 check (coins_earned >= 0),
  primary key (user_id, season_id)
);
create index if not exists season_progress_xp_idx on public.season_progress (season_id, xp desc, user_id);
create index if not exists season_progress_wins_idx on public.season_progress (season_id, wins desc, user_id);
create index if not exists season_progress_coins_idx on public.season_progress (season_id, coins_earned desc, user_id);

create table if not exists public.season_rewards (
  season_id text not null references public.seasons (id) on delete cascade,
  rank_from integer not null check (rank_from >= 1),
  rank_to   integer not null check (rank_to >= rank_from),
  coins     integer not null default 0 check (coins between 0 and 1000000),
  xp        integer not null default 0 check (xp between 0 and 1000000),
  item_id   text references public.game_items (id),
  primary key (season_id, rank_from)
);

create table if not exists public.season_results (
  season_id   text not null references public.seasons (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  game_id     text not null references public.economy_scopes (id),
  rank        integer not null check (rank >= 1),
  xp          integer not null,
  wins        integer not null,
  rewarded_at timestamptz,
  primary key (season_id, user_id)
);
comment on table public.season_results is 'Archived final ranking of an ended season (kept forever).';
create index if not exists season_results_rank_idx on public.season_results (season_id, rank);

-- ---------------------------------------------------------------------------
-- Gifts
-- ---------------------------------------------------------------------------

create table if not exists public.gift_catalog (
  id          text primary key check (id ~ '^[a-z][a-z0-9_]{2,40}$'),
  price_coins integer not null check (price_coins between 1 and 100000),
  animation   text not null default 'pop' check (animation ~ '^[a-z][a-z0-9_]{1,20}$'),
  rarity      text not null default 'common' check (rarity in ('common', 'rare', 'epic', 'legendary')),
  sort_order  integer not null default 0,
  is_active   boolean not null default true
);
comment on table public.gift_catalog is 'Sendable virtual gifts. Names are translated by id; animation is the key the app (and later the 3D rooms) plays.';

create table if not exists public.user_gifts (
  sender_id    uuid not null references auth.users (id) on delete cascade,
  id           uuid not null,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  gift_id      text not null references public.gift_catalog (id),
  price        integer not null check (price > 0),
  note         text check (note is null or char_length(note) <= 140),
  created_at   timestamptz not null default now(),
  seen_at      timestamptz,
  primary key (sender_id, id),
  check (sender_id <> recipient_id)
);
comment on table public.user_gifts is 'Gift history (sent and received). id = the sender''s request id (idempotency). The coins are in wallet_transactions (type gift).';
create index if not exists user_gifts_recipient_idx on public.user_gifts (recipient_id, created_at desc);
create index if not exists user_gifts_sender_idx on public.user_gifts (sender_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Profile showcase
-- ---------------------------------------------------------------------------

create table if not exists public.profile_showcase (
  user_id uuid not null references auth.users (id) on delete cascade,
  slot    integer not null check (slot between 0 and 15),
  item_id text not null,
  primary key (user_id, slot),
  unique (user_id, item_id),
  foreign key (user_id, item_id) references public.game_item_ownership (user_id, item_id) on delete cascade
);
comment on table public.profile_showcase is 'Owned, profile/venue-compatible items a user shows on their profile (and later in 3D venues).';

-- ---------------------------------------------------------------------------
-- RLS: on everywhere, no client privileges (functions read and write; RULES J.10)
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array[
    'economy_scopes', 'economy_settings', 'game_reward_configs', 'reward_multipliers', 'game_player_progress', 'wallets', 'wallet_transactions',
    'xp_transactions', 'economy_flags', 'game_item_categories', 'game_items', 'game_unlock_rules', 'game_item_ownership', 'game_equipped_items',
    'game_item_usage', 'game_store_products', 'store_purchases', 'missions', 'user_mission_progress', 'achievements', 'user_achievements',
    'daily_login_rewards', 'daily_login_state', 'daily_login_claims', 'weekly_progress', 'seasons', 'season_progress', 'season_rewards',
    'season_results', 'gift_catalog', 'user_gifts', 'profile_showcase'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Pure helpers (mirrored in src/features/rewards/engine/economy.ts; a test compares both with the same tables)
-- ---------------------------------------------------------------------------

-- The platform day: midnight Europe/Istanbul, server clock. The ONE place that decides what "today" is.
create or replace function public._economy_day() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Europe/Istanbul')::date;
$$;

create or replace function public._economy_week(d date) returns text
language sql immutable set search_path = '' as $$
  select to_char(d, 'IYYY-"W"IW');
$$;

-- Game XP needed to reach a level: base * L * (L - 1), L clamped to 1..cap.
create or replace function public._level_xp(lvl integer, base integer, cap integer) returns integer
language sql immutable set search_path = '' as $$
  select base * greatest(1, least(lvl, cap)) * (greatest(1, least(lvl, cap)) - 1);
$$;

-- The level of a game XP total for a (base, cap) curve. With (50, 99) it equals _reward_level (the global curve).
create or replace function public._level_of(xp integer, base integer, cap integer) returns integer
language plpgsql immutable set search_path = '' as $$
declare l int;
begin
  if xp is null or xp < 2 * base then return 1; end if;
  l := greatest(1, floor((1 + sqrt(1 + 4.0 * xp / base)) / 2)::int);
  while l > 1 and base * l * (l - 1) > xp loop l := l - 1; end loop;
  while l < cap and base * (l + 1) * l <= xp loop l := l + 1; end loop;
  return least(l, cap);
end;
$$;

create or replace function public._setting(k text) returns integer
language sql stable security definer set search_path = '' as $$
  select int_value from public.economy_settings where key = k;
$$;

-- What one player earns for one result under a config (jsonb of game_reward_configs), before multipliers and caps.
create or replace function public._reward_calc(cfg jsonb, st text, place integer, players integer, won boolean, units integer, first_today boolean)
returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when st = 'finished' and place between 1 and players and players >= (cfg->>'min_players')::int then jsonb_build_object(
      'xp', (cfg->>'participation_xp')::int + (cfg->>'rank_xp')::int * (players - place) + (cfg->>'unit_xp')::int * greatest(units, 0)
            + case when won then (cfg->>'win_xp')::int else 0 end + case when first_today then (cfg->>'first_day_xp')::int else 0 end,
      'coins', (cfg->>'coin_participation')::int + (cfg->>'coin_rank')::int * (players - place) + case when won then (cfg->>'coin_win')::int else 0 end)
    when st = 'dnf' and players >= (cfg->>'min_players')::int then jsonb_build_object('xp', (cfg->>'dnf_xp')::int, 'coins', 0)
    else jsonb_build_object('xp', 0, 'coins', 0)
  end;
$$;

-- ---------------------------------------------------------------------------
-- Wallet and XP ledgers
-- ---------------------------------------------------------------------------

-- The per-user mutex: every economy change of one user takes this row lock first (so two requests of one user never interleave).
create or replace function public._wallet_lock(uid uuid) returns public.wallets
language plpgsql security definer set search_path = '' as $$
declare w public.wallets;
begin
  insert into public.wallets (user_id) values (uid) on conflict (user_id) do nothing;
  select * into w from public.wallets where user_id = uid for update;
  return w;
end;
$$;

-- Wallet, global progress row and the starter items of a user (idempotent; called at the start of every economy entry point).
create or replace function public._economy_ensure_user(uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.wallets (user_id) values (uid) on conflict (user_id) do nothing;
  insert into public.reward_profiles (user_id) values (uid) on conflict (user_id) do nothing;
  insert into public.game_item_ownership (user_id, item_id, game_id, source)
  select uid, i.id, i.game_id, 'starter'
  from public.game_items i join public.game_unlock_rules r on r.item_id = i.id and r.kind = 'starter'
  where i.is_active
  on conflict (user_id, item_id) do nothing;
end;
$$;

-- Books coins (amount > 0) or spends them (amount < 0) with a ledger row. Idempotent per (user, key): a repeat changes nothing and
-- returns applied=false. Raises not_enough_coins when the balance would go below 0. Balance, totals and ledger move together.
create or replace function public._wallet_apply(uid uuid, amount integer, typ text, src_game text, key text, detail jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  w public.wallets;
  nb bigint;
begin
  w := public._wallet_lock(uid);
  if exists (select 1 from public.wallet_transactions t where t.user_id = uid and t.idempotency_key = key) then
    return jsonb_build_object('applied', false, 'balance', w.balance);
  end if;
  if amount = 0 then return jsonb_build_object('applied', false, 'balance', w.balance); end if;
  if w.balance + amount < 0 then raise exception 'not_enough_coins' using errcode = 'P0001'; end if;
  nb := w.balance + amount;
  update public.wallets set
    balance = nb,
    total_earned = total_earned + greatest(amount, 0),
    total_spent = total_spent + greatest(-amount, 0),
    earned_play = earned_play + case when amount > 0 and typ in ('game_reward', 'mission_reward', 'daily_login', 'achievement_reward', 'event_reward', 'season_reward') then amount else 0 end,
    updated_at = now()
  where user_id = uid;
  insert into public.wallet_transactions (user_id, amount, balance_after, type, source_game_id, idempotency_key, day, detail)
  values (uid, amount, nb, typ, src_game, key, public._economy_day(), coalesce(detail, '{}'::jsonb));
  return jsonb_build_object('applied', true, 'balance', nb);
end;
$$;

-- Books XP into ONE scope ('global' or a game id) with a ledger row; updates that scope's progress and level only.
-- Idempotent per (user, scope, source_type, event_ref). Returns applied and the level before/after in that scope.
create or replace function public._xp_apply(uid uuid, scope text, amount integer, src_game text, typ text, ref text, ver integer default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  ins  bigint;
  nxp  int;
  base int;
  cap  int;
begin
  if amount is null or amount <= 0 then return jsonb_build_object('applied', false); end if;
  perform public._wallet_lock(uid);
  insert into public.xp_transactions (user_id, game_id, source_game_id, amount, source_type, event_ref, config_version, day)
  values (uid, scope, src_game, amount, typ, ref, ver, public._economy_day())
  on conflict (user_id, game_id, source_type, event_ref) do nothing
  returning id into ins;
  if ins is null then return jsonb_build_object('applied', false); end if;
  if scope = 'global' then
    insert into public.reward_profiles as p (user_id, xp) values (uid, amount)
    on conflict (user_id) do update set xp = p.xp + excluded.xp, updated_at = now()
    returning p.xp into nxp;
    return jsonb_build_object('applied', true, 'level_before', public._reward_level(nxp - amount), 'level_after', public._reward_level(nxp), 'xp', nxp);
  end if;
  select c.level_base, c.level_cap into base, cap from public.game_reward_configs c where c.game_id = scope and c.is_active;
  base := coalesce(base, 50);
  cap := coalesce(cap, 99);
  insert into public.game_player_progress as g (user_id, game_id, xp, level) values (uid, scope, amount, public._level_of(amount, base, cap))
  on conflict (user_id, game_id) do update set xp = g.xp + excluded.xp, level = public._level_of(g.xp + excluded.xp, base, cap), updated_at = now()
  returning g.xp into nxp;
  return jsonb_build_object('applied', true, 'level_before', public._level_of(nxp - amount, base, cap), 'level_after', public._level_of(nxp, base, cap), 'xp', nxp);
end;
$$;

-- XP of a mission / achievement / login / season: into its scope, plus the global share (the scope's global_xp_percent; 100 for global).
create or replace function public._xp_pair(uid uuid, scope text, amount integer, typ text, ref text) returns void
language plpgsql security definer set search_path = '' as $$
declare pct int := 100; ver int;
begin
  if amount is null or amount <= 0 then return; end if;
  if scope = 'global' then
    perform public._xp_apply(uid, 'global', amount, 'global', typ, ref, null);
    return;
  end if;
  select c.global_xp_percent, c.version into pct, ver from public.game_reward_configs c where c.game_id = scope and c.is_active;
  pct := coalesce(pct, 100);
  perform public._xp_apply(uid, scope, amount, scope, typ, ref, ver);
  perform public._xp_apply(uid, 'global', amount * pct / 100, scope, typ, ref, ver);
end;
$$;

-- ---------------------------------------------------------------------------
-- Items: rules, grants, auto-unlock
-- ---------------------------------------------------------------------------

-- The level of a user in a scope (global level or that game's level).
create or replace function public._scope_level(uid uuid, scope text) returns integer
language sql stable security definer set search_path = '' as $$
  select case when scope = 'global'
              then public._reward_level(coalesce((select p.xp from public.reward_profiles p where p.user_id = uid), 0))
              else coalesce((select g.level from public.game_player_progress g where g.user_id = uid and g.game_id = scope), 1) end;
$$;

-- Has this achievement been unlocked by this user? (table defined above; used by rules and rewards)
create or replace function public._has_achievement(uid uuid, aid text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_achievements a where a.user_id = uid and a.achievement_id = aid and a.unlocked_at is not null);
$$;

-- The number a rule is measured by right now, and whether it is met. Isolated: a game's rules read only that game's progress.
create or replace function public._rule_state(uid uuid, r public.game_unlock_rules, scope text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare cur int := 0; goal int := 1; met boolean := false;
begin
  case r.kind
    when 'starter' then met := true; cur := 1;
    when 'level' then
      goal := r.level; cur := public._scope_level(uid, scope); met := cur >= goal;
    when 'wins' then
      goal := r.wins;
      cur := coalesce((select g.wins from public.game_player_progress g where g.user_id = uid and g.game_id = scope), 0);
      met := cur >= goal;
    when 'achievement' then
      met := public._has_achievement(uid, r.ref); cur := case when met then 1 else 0 end;
    when 'mission' then
      met := exists (select 1 from public.user_mission_progress m where m.user_id = uid and m.mission_id = r.ref and m.claimed_at is not null);
      cur := case when met then 1 else 0 end;
    when 'collection' then
      goal := cardinality(r.collection);
      cur := (select count(*) from public.game_item_ownership o where o.user_id = uid and o.item_id = any (r.collection));
      met := cur >= goal;
    when 'coin' then
      goal := r.price_coins; cur := 0; met := false;
    else
      met := false; cur := 0;
  end case;
  return jsonb_build_object('kind', r.kind, 'level', r.level, 'wins', r.wins, 'ref', r.ref, 'price', r.price_coins, 'min_level', r.min_level,
                            'current', cur, 'goal', goal, 'met', met);
end;
$$;

-- Gives an item to a user once. Returns 'granted', 'duplicate' (already owned, policy deny), 'compensated' (already owned, coins paid
-- by the item's duplicate policy) or 'missing'. Never raises for a duplicate: a reward must not fail because the item was already bought.
create or replace function public._item_grant(uid uuid, iid text, src text, ref text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  it public.game_items;
  n int;
  wt text;
begin
  select * into it from public.game_items where id = iid and is_active;
  if not found then return 'missing'; end if;
  perform public._wallet_lock(uid);
  insert into public.game_item_ownership (user_id, item_id, game_id, source, source_ref) values (uid, iid, it.game_id, src, ref)
  on conflict (user_id, item_id) do nothing;
  get diagnostics n = row_count;
  if n = 1 then return 'granted'; end if;
  if it.duplicate_policy = 'coins' and it.duplicate_coins > 0 and src <> 'purchase' then
    wt := case src when 'achievement' then 'achievement_reward' when 'mission' then 'mission_reward' else 'event_reward' end;
    perform public._wallet_apply(uid, it.duplicate_coins, wt, it.game_id, 'dup:' || iid || ':' || src || ':' || coalesce(ref, ''),
                                 jsonb_build_object('item', iid, 'duplicate', true));
    return 'compensated';
  end if;
  return 'duplicate';
end;
$$;

-- Grants every not-yet-owned item of these scopes whose self-unlocking rule (starter, level, wins, achievement, mission, collection) is met.
-- Returns the item ids granted now. coin and event items never unlock here (purchase / service role only).
create or replace function public._economy_check_unlocks(uid uuid, scopes text[]) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  r   record;
  got text[] := '{}';
  pass int := 0;
  more boolean := true;
begin
  -- A collection can be completed by an item granted in the same call: repeat while something new was granted.
  while more and pass < 4 loop
    more := false;
    pass := pass + 1;
    for r in
      select i.id as item_id, i.game_id, ru.kind, ru.id as rule_id
      from public.game_items i join public.game_unlock_rules ru on ru.item_id = i.id
      where i.is_active and i.game_id = any (scopes) and ru.kind in ('starter', 'level', 'wins', 'achievement', 'mission', 'collection')
        and not exists (select 1 from public.game_item_ownership o where o.user_id = uid and o.item_id = i.id)
    loop
      if (public._rule_state(uid, (select x from public.game_unlock_rules x where x.id = r.rule_id), r.game_id))->>'met' = 'true' then
        if public._item_grant(uid, r.item_id, r.kind, r.rule_id::text) = 'granted' then
          got := got || r.item_id;
          more := true;
        end if;
      end if;
    end loop;
  end loop;
  return got;
end;
$$;

-- ---------------------------------------------------------------------------
-- The reward engine: one result of a game -> game XP, global XP, coins, progress, items, missions, achievements
-- ---------------------------------------------------------------------------

-- Books the reward of ONE player for ONE finished result. Called only by the award triggers (never by a client).
--   src 'racing' | 'game'; st 'finished' | 'dnf'; place 1..players; won = first place without a tie; units = laps (racing) or 0;
--   duration in seconds; score optional; ctx = extra facts for the history (track, mode, item_id of the car used, ...).
-- Returns the reward detail, or null when nothing is paid (game not configured, not eligible, too few players, too short, already booked).
-- The wallet row lock makes it single-file per user; the unique index on reward_events (source, session_id, user_id) is the backstop.
create or replace function public._reward_book_session(uid uuid, gid text, sid uuid, src text, st text, place integer, players integer,
                                                       won boolean, units integer, duration integer, score integer, ctx jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cfg      public.game_reward_configs;
  today    date := public._economy_day();
  booked   int;
  fin_today int;
  xp_today int;
  coin_today int;
  capped   boolean;
  trunc    boolean := false;
  first    boolean;
  calc     jsonb;
  m        record;
  mx       int := 100;
  mc       int := 100;
  mmax     int := coalesce(public._setting('max_multiplier_x100'), 500);
  gx       int;
  gc       int;
  glx      int;
  g_xp_day int;
  g_coin_day int;
  gp       public.game_player_progress;
  xr       jsonb;
  glr      jsonb;
  streak   int;
  p        public.reward_profiles;
  used_item text;
  after    jsonb;
  detail   jsonb;
begin
  select * into cfg from public.game_reward_configs c where c.game_id = gid and c.is_active;
  if not found or not cfg.eligible then return null; end if;
  if players < cfg.min_players or coalesce(duration, 0) < cfg.min_play_seconds then return null; end if;

  perform public._economy_ensure_user(uid);
  perform public._wallet_lock(uid);
  if exists (select 1 from public.reward_events e where e.source = src and e.session_id = sid and e.user_id = uid) then return null; end if;

  select count(*), coalesce(sum(e.xp), 0), coalesce(sum(e.coins) filter (where e.coins > 0), 0), count(*) filter (where e.detail->>'status' = 'finished')
    into booked, xp_today, coin_today, fin_today
  from public.reward_events e
  where e.user_id = uid and e.game_id = gid and e.day = today and e.source in ('racing', 'game');
  capped := cfg.daily_reward_cap is not null and booked >= cfg.daily_reward_cap;
  first := st = 'finished' and fin_today = 0 and not capped;

  for m in select xp_x100, coin_x100 from public.reward_multipliers
           where is_active and now() >= starts_at and now() < ends_at and game_id in (gid, 'global') loop
    mx := mx * m.xp_x100 / 100;
    mc := mc * m.coin_x100 / 100;
  end loop;
  mx := least(mx, mmax);
  mc := least(mc, mmax);

  calc := public._reward_calc(to_jsonb(cfg), st, place, players, won, coalesce(units, 0), first);
  gx := (calc->>'xp')::int * mx / 100;
  gc := (calc->>'coins')::int * mc / 100;
  if capped then
    gx := 0; gc := 0;
    insert into public.economy_flags (user_id, game_id, kind, detail) values (uid, gid, 'daily_cap_reached', jsonb_build_object('rewarded_today', booked))
    on conflict do nothing;
  end if;
  if cfg.daily_xp_cap is not null and gx > greatest(0, cfg.daily_xp_cap - xp_today) then gx := greatest(0, cfg.daily_xp_cap - xp_today); trunc := true; end if;
  if cfg.daily_coin_cap is not null and gc > greatest(0, cfg.daily_coin_cap - coin_today) then gc := greatest(0, cfg.daily_coin_cap - coin_today); trunc := true; end if;

  glx := gx * cfg.global_xp_percent / 100;
  select coalesce(sum(t.amount), 0) into g_xp_day from public.xp_transactions t
    where t.user_id = uid and t.game_id = 'global' and t.source_type = 'game_reward' and t.day = today;
  select coalesce(sum(t.amount), 0) into g_coin_day from public.wallet_transactions t
    where t.user_id = uid and t.type = 'game_reward' and t.day = today and t.amount > 0;
  if glx > greatest(0, public._setting('global_daily_xp_cap') - g_xp_day) then
    glx := greatest(0, public._setting('global_daily_xp_cap') - g_xp_day); trunc := true;
    insert into public.economy_flags (user_id, game_id, kind) values (uid, 'global', 'global_cap_reached') on conflict do nothing;
  end if;
  if gc > greatest(0, public._setting('global_daily_coin_cap') - g_coin_day) then
    gc := greatest(0, public._setting('global_daily_coin_cap') - g_coin_day); trunc := true;
    insert into public.economy_flags (user_id, game_id, kind) values (uid, 'global', 'global_cap_reached') on conflict do nothing;
  end if;
  if gx + gc >= 5000 then
    insert into public.economy_flags (user_id, game_id, kind, detail) values (uid, gid, 'big_reward', jsonb_build_object('xp', gx, 'coins', gc, 'session', sid))
    on conflict do nothing;
  end if;

  -- Game progress: counters first, then the XP (which moves the level).
  insert into public.game_player_progress (user_id, game_id) values (uid, gid) on conflict (user_id, game_id) do nothing;
  select * into gp from public.game_player_progress g where g.user_id = uid and g.game_id = gid for update;
  update public.game_player_progress g set
    games_played = g.games_played + 1,
    wins = g.wins + case when won then 1 else 0 end,
    podiums = g.podiums + case when st = 'finished' and place <= 3 then 1 else 0 end,
    win_streak = case when won then g.win_streak + 1 else 0 end,
    best_win_streak = greatest(g.best_win_streak, case when won then g.win_streak + 1 else 0 end),
    best_score = case when score is null then g.best_score else greatest(coalesce(g.best_score, score), score) end,
    last_played_at = now(), updated_at = now()
  where g.user_id = uid and g.game_id = gid;
  xr := public._xp_apply(uid, gid, gx, gid, 'game_reward', sid::text, cfg.version);
  glr := public._xp_apply(uid, 'global', glx, gid, 'game_reward', sid::text, cfg.version);
  perform public._wallet_apply(uid, gc, 'game_reward', gid, 'game:' || sid::text,
                               jsonb_build_object('session', sid, 'place', place, 'players', players, 'won', won));

  -- Play-day streak (global): any rewarded day.
  select * into p from public.reward_profiles r where r.user_id = uid for update;
  streak := case when p.last_race_day = today then greatest(p.streak_days, 1) when p.last_race_day = today - 1 then p.streak_days + 1 else 1 end;
  update public.reward_profiles set streak_days = streak, best_streak = greatest(best_streak, streak), last_race_day = today, updated_at = now()
  where user_id = uid;

  -- Which item was used (a car): usage statistics for "win with this car".
  used_item := ctx->>'item_id';
  if used_item is not null and exists (select 1 from public.game_items i where i.id = used_item and i.game_id = gid) then
    insert into public.game_item_usage as u (user_id, item_id, game_id, games, wins) values (uid, used_item, gid, 1, case when won then 1 else 0 end)
    on conflict (user_id, item_id) do update set games = u.games + 1, wins = u.wins + excluded.wins;
  end if;

  after := public._economy_after_reward(uid, gid, gx, glx, gc, won, st, ctx);

  detail := coalesce(ctx, '{}'::jsonb) || jsonb_build_object(
    'game_id', gid, 'status', st, 'place', place, 'drivers', players, 'won', won, 'first_today', first, 'capped', capped, 'truncated', trunc,
    'streak', streak, 'config_version', cfg.version, 'game_xp', gx, 'global_xp', glx,
    'xp_x100', mx, 'coin_x100', mc,
    'level_before', coalesce((xr->>'level_before')::int, gp.level), 'level_after', coalesce((xr->>'level_after')::int, gp.level),
    'global_level_before', coalesce((glr->>'level_before')::int, public._scope_level(uid, 'global')),
    'global_level_after', coalesce((glr->>'level_after')::int, public._scope_level(uid, 'global')),
    'items', coalesce(after->'items', '[]'::jsonb), 'achievements', coalesce(after->'achievements', '[]'::jsonb));
  insert into public.reward_events (user_id, source, session_id, xp, coins, day, detail, game_id, config_version, global_xp)
  values (uid, src, sid, gx, gc, today, detail, gid, cfg.version, glx);
  return detail;
end;
$$;

-- ---------------------------------------------------------------------------
-- Seed: reward configs (the numbers every game paid before phase 8: nothing changes for players, the numbers are now data)
-- ---------------------------------------------------------------------------

insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true,
       case when g.id = 'racing' then 40 else 25 end, case when g.id = 'racing' then 50 else 40 end,
       case when g.id = 'racing' then 20 else 15 end, case when g.id = 'racing' then 10 else 0 end, 25, case when g.id = 'racing' then 10 else 0 end,
       case when g.id = 'racing' then 10 else 8 end, case when g.id = 'racing' then 15 else 12 end, case when g.id = 'racing' then 5 else 4 end,
       2, case when g.id = 'racing' then 0 else 15 end, 20, 100,
       case when g.id = 'racing' then 'racing: 40 + 10/lap + 20 per driver behind + 50 win + 25 first race of the day (= phase 6)'
            else '25 + 15 per player behind + 40 win + 25 first game of the day (= phase 7 rewards)' end
from public.games g
where g.id in ('racing', 'trivia', 'word_chain', 'memory', 'subway')
on conflict (game_id, version) do nothing;

-- ---------------------------------------------------------------------------
-- Seed: item categories, items, rules, store products
-- ---------------------------------------------------------------------------

insert into public.game_item_categories (id, game_id, slot, global_slot, sort_order) values
  ('racing_vehicle', 'racing', 'vehicle', null, 10), ('racing_paint', 'racing', 'paint', null, 20), ('racing_wheels', 'racing', 'wheels', null, 30),
  ('racing_livery', 'racing', 'livery', null, 40), ('racing_neon', 'racing', 'neon', null, 50), ('racing_title', 'racing', 'title', 'title', 60),
  ('racing_badge', 'racing', 'badge', 'badge', 70), ('racing_collection', 'racing', 'collection', null, 80),
  ('trivia_title', 'trivia', 'title', 'title', 10), ('trivia_badge', 'trivia', 'badge', 'badge', 20),
  ('memory_title', 'memory', 'title', 'title', 10), ('memory_badge', 'memory', 'badge', 'badge', 20),
  ('word_chain_title', 'word_chain', 'title', 'title', 10), ('word_chain_badge', 'word_chain', 'badge', 'badge', 20),
  ('subway_title', 'subway', 'title', 'title', 10), ('subway_badge', 'subway', 'badge', 'badge', 20),
  ('global_frame', 'global', 'frame', 'frame', 10), ('global_title', 'global', 'title', 'title', 20), ('global_badge', 'global', 'badge', 'badge', 30),
  ('global_emote', 'global', 'emote', null, 40), ('global_avatar_clothing', 'global', 'clothing', null, 50),
  ('global_avatar_hair', 'global', 'hair', null, 60), ('global_avatar_accessory', 'global', 'accessory', null, 70)
on conflict (id) do update set game_id = excluded.game_id, slot = excluded.slot, global_slot = excluded.global_slot, sort_order = excluded.sort_order;

-- id, game, category, rarity, usage_scope, contexts, meta, sort
insert into public.game_items (id, game_id, category_id, rarity, usage_scope, contexts, duplicate_policy, duplicate_coins, meta, sort_order) values
  -- Racing cars (usable in racing, on the profile and in 3D venues; NOT automatically in other games)
  ('racing_car_nomad_x', 'racing', 'racing_vehicle', 'common', 'multi_context', '{game,profile,venue}', 'deny', 0, '{"vehicle_id":"nomad_x","class":"compact"}', 10),
  ('racing_car_falcon_s', 'racing', 'racing_vehicle', 'common', 'multi_context', '{game,profile,venue}', 'deny', 0, '{"vehicle_id":"falcon_s","class":"sedan"}', 20),
  ('racing_car_aurora_gt', 'racing', 'racing_vehicle', 'rare', 'multi_context', '{game,profile,venue}', 'deny', 0, '{"vehicle_id":"aurora_gt","class":"sports"}', 30),
  ('racing_car_vortex_r', 'racing', 'racing_vehicle', 'epic', 'multi_context', '{game,profile,venue}', 'coins', 200, '{"vehicle_id":"vortex_r","class":"race"}', 40),
  ('racing_car_pulse_e', 'racing', 'racing_vehicle', 'legendary', 'multi_context', '{game,profile,venue}', 'deny', 0, '{"vehicle_id":"pulse_e","class":"super"}', 50),
  -- The six phase-6 paints keep their ids; ref = the paint index of vehicles.ts PAINTS
  ('racing_paint_neon_pink', 'racing', 'racing_paint', 'rare', 'game_only', '{game}', 'deny', 0, '{"ref":10}', 10),
  ('racing_paint_neon_cyan', 'racing', 'racing_paint', 'rare', 'game_only', '{game}', 'deny', 0, '{"ref":11}', 20),
  ('racing_paint_chrome', 'racing', 'racing_paint', 'rare', 'game_only', '{game}', 'deny', 0, '{"ref":9}', 30),
  ('racing_paint_gold', 'racing', 'racing_paint', 'epic', 'game_only', '{game}', 'deny', 0, '{"ref":8}', 40),
  ('racing_paint_lime', 'racing', 'racing_paint', 'epic', 'game_only', '{game}', 'deny', 0, '{"ref":12}', 50),
  ('racing_paint_copper', 'racing', 'racing_paint', 'epic', 'game_only', '{game}', 'deny', 0, '{"ref":13}', 60),
  ('racing_wheels_sport', 'racing', 'racing_wheels', 'common', 'game_only', '{game}', 'deny', 0, '{"style":"sport"}', 10),
  ('racing_wheels_chrome', 'racing', 'racing_wheels', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"chrome"}', 20),
  ('racing_wheels_gold', 'racing', 'racing_wheels', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"gold"}', 30),
  ('racing_livery_stripes', 'racing', 'racing_livery', 'rare', 'game_only', '{game}', 'deny', 0, '{"style":"stripes"}', 10),
  ('racing_livery_flames', 'racing', 'racing_livery', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"flames"}', 20),
  ('racing_livery_carbon', 'racing', 'racing_livery', 'epic', 'game_only', '{game}', 'deny', 0, '{"style":"carbon"}', 30),
  ('racing_livery_launch', 'racing', 'racing_livery', 'legendary', 'game_only', '{game}', 'coins', 300, '{"style":"launch"}', 40),
  ('racing_neon_blue', 'racing', 'racing_neon', 'epic', 'game_only', '{game}', 'deny', 0, '{"colour":"blue"}', 10),
  ('racing_neon_pink', 'racing', 'racing_neon', 'epic', 'game_only', '{game}', 'deny', 0, '{"colour":"pink"}', 20),
  ('racing_title_racer', 'racing', 'racing_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 10),
  ('racing_title_legend', 'racing', 'racing_title', 'legendary', 'multi_context', '{game,profile}', 'deny', 0, '{}', 20),
  ('racing_badge_first_win', 'racing', 'racing_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"trophy"}', 10),
  ('racing_badge_streak', 'racing', 'racing_badge', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"flame"}', 20),
  ('racing_collection_garage', 'racing', 'racing_collection', 'legendary', 'multi_context', '{game,profile,venue}', 'deny', 0, '{"icon":"car-sport"}', 10),
  -- Other games: titles and badges (shown on the profile)
  ('trivia_title_scholar', 'trivia', 'trivia_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 10),
  ('trivia_title_master', 'trivia', 'trivia_title', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{}', 20),
  ('trivia_badge_winner', 'trivia', 'trivia_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"ribbon"}', 10),
  ('memory_title_sharp', 'memory', 'memory_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 10),
  ('memory_title_master', 'memory', 'memory_title', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{}', 20),
  ('memory_badge_winner', 'memory', 'memory_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"ribbon"}', 10),
  ('word_chain_title_wordsmith', 'word_chain', 'word_chain_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 10),
  ('word_chain_title_master', 'word_chain', 'word_chain_title', 'epic', 'multi_context', '{game,profile}', 'deny', 0, '{}', 20),
  ('word_chain_badge_winner', 'word_chain', 'word_chain_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"ribbon"}', 10),
  ('subway_title_runner', 'subway', 'subway_title', 'rare', 'multi_context', '{game,profile}', 'deny', 0, '{}', 10),
  ('subway_badge_winner', 'subway', 'subway_badge', 'common', 'multi_context', '{game,profile}', 'deny', 0, '{"icon":"ribbon"}', 10),
  -- Global (SocialHub-wide) cosmetics
  ('global_frame_neon', 'global', 'global_frame', 'rare', 'socialhub_global', '{profile}', 'deny', 0, '{"colour":"#22D3EE"}', 10),
  ('global_frame_gold', 'global', 'global_frame', 'epic', 'socialhub_global', '{profile}', 'deny', 0, '{"colour":"#F59E0B"}', 20),
  ('global_frame_champion', 'global', 'global_frame', 'legendary', 'socialhub_global', '{profile}', 'deny', 0, '{"colour":"#EC4899"}', 30),
  ('global_badge_star', 'global', 'global_badge', 'common', 'socialhub_global', '{profile,chat}', 'deny', 0, '{"icon":"star"}', 10),
  ('global_badge_veteran', 'global', 'global_badge', 'epic', 'socialhub_global', '{profile,chat}', 'deny', 0, '{"icon":"shield"}', 20),
  ('global_badge_loyal', 'global', 'global_badge', 'rare', 'socialhub_global', '{profile,chat}', 'deny', 0, '{"icon":"calendar"}', 30),
  ('global_title_regular', 'global', 'global_title', 'common', 'socialhub_global', '{profile,chat}', 'deny', 0, '{}', 10),
  ('global_title_legend', 'global', 'global_title', 'legendary', 'socialhub_global', '{profile,chat}', 'deny', 0, '{}', 20)
on conflict (id) do update set game_id = excluded.game_id, category_id = excluded.category_id, rarity = excluded.rarity,
  usage_scope = excluded.usage_scope, contexts = excluded.contexts, duplicate_policy = excluded.duplicate_policy,
  duplicate_coins = excluded.duplicate_coins, meta = excluded.meta, sort_order = excluded.sort_order;

-- Rules: how each item is got (starter / level / wins / achievement / mission / event / coin / collection). Several per item = several ways.
insert into public.game_unlock_rules (item_id, kind, level, wins, ref, price_coins, min_level, collection) values
  ('racing_car_nomad_x', 'starter', null, null, null, null, 1, null),
  ('racing_car_falcon_s', 'starter', null, null, null, null, 1, null),
  ('racing_car_aurora_gt', 'level', 5, null, null, null, 1, null),
  ('racing_car_aurora_gt', 'coin', null, null, null, 500, 3, null),
  ('racing_car_vortex_r', 'level', 10, null, null, null, 1, null),
  ('racing_car_vortex_r', 'coin', null, null, null, 900, 8, null),
  ('racing_car_pulse_e', 'level', 15, null, null, null, 1, null),
  ('racing_paint_neon_pink', 'coin', null, null, null, 60, 1, null),
  ('racing_paint_neon_cyan', 'coin', null, null, null, 60, 1, null),
  ('racing_paint_chrome', 'coin', null, null, null, 100, 2, null),
  ('racing_paint_gold', 'coin', null, null, null, 150, 3, null),
  ('racing_paint_lime', 'coin', null, null, null, 200, 4, null),
  ('racing_paint_copper', 'coin', null, null, null, 300, 5, null),
  ('racing_wheels_sport', 'level', 3, null, null, null, 1, null),
  ('racing_wheels_chrome', 'coin', null, null, null, 120, 6, null),
  ('racing_wheels_gold', 'achievement', null, null, 'wins_10', null, 1, null),
  ('racing_livery_stripes', 'level', 8, null, null, null, 1, null),
  ('racing_livery_flames', 'coin', null, null, null, 400, 12, null),
  ('racing_livery_carbon', 'achievement', null, null, 'racing_races_100', null, 1, null),
  ('racing_livery_launch', 'event', null, null, 'launch_2026', null, 1, null),
  ('racing_neon_blue', 'level', 20, null, null, null, 1, null),
  ('racing_neon_pink', 'coin', null, null, null, 600, 12, null),
  ('racing_title_racer', 'level', 10, null, null, null, 1, null),
  ('racing_title_legend', 'level', 30, null, null, null, 1, null),
  ('racing_badge_first_win', 'achievement', null, null, 'first_win', null, 1, null),
  ('racing_badge_streak', 'achievement', null, null, 'racing_win_streak_5', null, 1, null),
  ('racing_collection_garage', 'collection', null, null, null, null, 1, '{racing_car_nomad_x,racing_car_falcon_s,racing_car_aurora_gt,racing_car_vortex_r,racing_car_pulse_e}'),
  ('trivia_title_scholar', 'level', 5, null, null, null, 1, null),
  ('trivia_title_master', 'level', 20, null, null, null, 1, null),
  ('trivia_badge_winner', 'achievement', null, null, 'trivia_first_win', null, 1, null),
  ('memory_title_sharp', 'level', 5, null, null, null, 1, null),
  ('memory_title_master', 'level', 20, null, null, null, 1, null),
  ('memory_badge_winner', 'achievement', null, null, 'memory_first_win', null, 1, null),
  ('word_chain_title_wordsmith', 'level', 5, null, null, null, 1, null),
  ('word_chain_title_master', 'level', 20, null, null, null, 1, null),
  ('word_chain_badge_winner', 'achievement', null, null, 'word_chain_first_win', null, 1, null),
  ('subway_title_runner', 'level', 5, null, null, null, 1, null),
  ('subway_badge_winner', 'achievement', null, null, 'subway_first_win', null, 1, null),
  ('global_frame_neon', 'coin', null, null, null, 300, 3, null),
  ('global_frame_gold', 'coin', null, null, null, 800, 10, null),
  ('global_frame_champion', 'achievement', null, null, 'global_wins_25', null, 1, null),
  ('global_badge_star', 'coin', null, null, null, 150, 1, null),
  ('global_badge_veteran', 'level', 20, null, null, null, 1, null),
  ('global_badge_loyal', 'achievement', null, null, 'login_streak_7', null, 1, null),
  ('global_title_regular', 'level', 5, null, null, null, 1, null),
  ('global_title_legend', 'level', 30, null, null, null, 1, null)
on conflict do nothing;

-- Everything but the free starters is listed in its game's store (the store shows how else an item can be got).
insert into public.game_store_products (item_id, featured, sort_order)
select i.id, i.rarity = 'legendary', i.sort_order
from public.game_items i
where not exists (select 1 from public.game_unlock_rules r where r.item_id = i.id and r.kind = 'starter')
on conflict (item_id) do nothing;

-- ---------------------------------------------------------------------------
-- Backfill from the phase 6/7 rewards (idempotent; keeps every number players already have)
-- ---------------------------------------------------------------------------

update public.reward_events set game_id = case source when 'game' then detail->>'game_id' else 'racing' end
where game_id is null and exists (select 1 from public.economy_scopes s where s.id = case source when 'game' then detail->>'game_id' else 'racing' end);

-- Wallets: the old balance, with earned/spent totals from the old events.
insert into public.wallets (user_id, balance, total_earned, total_spent, earned_play)
select p.user_id, p.coins, coalesce(e.earned, 0), coalesce(e.spent, 0), coalesce(e.earned, 0)
from public.reward_profiles p
left join (select user_id, sum(coins) filter (where coins > 0) as earned, -sum(coins) filter (where coins < 0) as spent from public.reward_events group by user_id) e
  on e.user_id = p.user_id
on conflict (user_id) do nothing;

insert into public.wallet_transactions (user_id, amount, balance_after, type, source_game_id, idempotency_key, day, detail, created_at)
select e.user_id, e.coins, greatest(0, sum(e.coins) over (partition by e.user_id order by e.id)),
       case e.source when 'unlock' then 'store_purchase' else 'game_reward' end, e.game_id, 'legacy:' || e.id, e.day,
       jsonb_build_object('legacy', true, 'event', e.id), e.created_at
from public.reward_events e
where e.coins <> 0 and e.game_id is not null
on conflict (user_id, idempotency_key) do nothing;

-- Any difference between the old balance and the rebuilt ledger becomes one explicit adjustment row (nothing is hidden).
insert into public.wallet_transactions (user_id, amount, balance_after, type, source_game_id, idempotency_key, detail)
select w.user_id, (w.balance - l.s)::int, w.balance, 'admin_adjustment', null, 'legacy:reconcile', jsonb_build_object('legacy', true, 'reason', 'opening balance')
from public.wallets w
join (select user_id, coalesce(sum(amount), 0) as s from public.wallet_transactions group by user_id) l on l.user_id = w.user_id
where w.balance <> l.s
on conflict (user_id, idempotency_key) do nothing;
insert into public.wallet_transactions (user_id, amount, balance_after, type, source_game_id, idempotency_key, detail)
select w.user_id, w.balance::int, w.balance, 'admin_adjustment', null, 'legacy:reconcile', jsonb_build_object('legacy', true, 'reason', 'opening balance')
from public.wallets w
where w.balance > 0 and not exists (select 1 from public.wallet_transactions t where t.user_id = w.user_id)
on conflict (user_id, idempotency_key) do nothing;

-- XP ledger: one row in the game's scope and one in the global scope per old reward.
insert into public.xp_transactions (user_id, game_id, source_game_id, amount, source_type, event_ref, config_version, day, created_at)
select e.user_id, e.game_id, e.game_id, e.xp, 'legacy', 'legacy:' || e.id, 1, e.day, e.created_at
from public.reward_events e where e.xp > 0 and e.game_id is not null and e.source in ('racing', 'game')
on conflict (user_id, game_id, source_type, event_ref) do nothing;
insert into public.xp_transactions (user_id, game_id, source_game_id, amount, source_type, event_ref, config_version, day, created_at)
select e.user_id, 'global', e.game_id, e.xp, 'legacy', 'legacy:' || e.id, 1, e.day, e.created_at
from public.reward_events e where e.xp > 0 and e.game_id is not null and e.source in ('racing', 'game')
on conflict (user_id, game_id, source_type, event_ref) do nothing;

-- Game progress rebuilt from the old events (racing counted every race, the other games every rewarded game).
insert into public.game_player_progress (user_id, game_id, xp, level, games_played, wins, podiums, last_played_at)
select e.user_id, e.game_id, sum(e.xp)::int, public._level_of(sum(e.xp)::int, 50, 99), count(*)::int,
       count(*) filter (where (e.detail->>'won') = 'true' or (e.source = 'racing' and e.detail->>'status' = 'finished' and (e.detail->>'place')::int = 1))::int,
       count(*) filter (where e.detail->>'status' = 'finished' and (e.detail->>'place')::int <= 3)::int,
       max(e.created_at)
from public.reward_events e
where e.source in ('racing', 'game') and e.game_id is not null
group by e.user_id, e.game_id
on conflict (user_id, game_id) do nothing;

-- What was unlocked with the old shop (same item ids).
insert into public.game_item_ownership (user_id, item_id, game_id, source, source_ref, acquired_at)
select u.user_id, u.item_id, i.game_id, 'migration', 'phase6', u.unlocked_at
from public.reward_unlocks u join public.game_items i on i.id = u.item_id
on conflict (user_id, item_id) do nothing;

-- ---------------------------------------------------------------------------
-- Items, inventory, store (client functions: SECURITY DEFINER, empty search_path, auth.uid(), stable error codes)
-- ---------------------------------------------------------------------------

create or replace function public._item_json(uid uuid, it public.game_items) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.game_item_categories;
  o public.game_item_ownership;
  prod public.game_store_products;
begin
  select * into c from public.game_item_categories where id = it.category_id;
  select * into o from public.game_item_ownership where user_id = uid and item_id = it.id;
  select * into prod from public.game_store_products where item_id = it.id;
  return jsonb_build_object(
    'id', it.id, 'game_id', it.game_id, 'category', it.category_id, 'slot', c.slot, 'global_slot', c.global_slot,
    'rarity', it.rarity, 'usage_scope', it.usage_scope, 'contexts', to_jsonb(it.contexts), 'meta', it.meta, 'sort', it.sort_order,
    'owned', o.item_id is not null, 'source', o.source, 'acquired_at', o.acquired_at,
    'equipped', exists (select 1 from public.game_equipped_items e where e.user_id = uid and e.item_id = it.id),
    'rules', (select coalesce(jsonb_agg(public._rule_state(uid, r, it.game_id) order by r.id), '[]'::jsonb)
              from public.game_unlock_rules r where r.item_id = it.id),
    'listed', prod.item_id is not null and prod.is_active and (prod.available_from is null or prod.available_from <= now())
              and (prod.available_until is null or prod.available_until > now()),
    'featured', coalesce(prod.featured, false));
end;
$$;

-- Everything a scope's inventory screen / store / garage needs in one call: every item with owned / equipped / how to unlock.
create or replace function public.economy_items(scope text, only_listed boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
begin
  if not exists (select 1 from public.economy_scopes s where s.id = scope) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._check_rate('economy_read');
  perform public._economy_ensure_user(me);
  return jsonb_build_object(
    'scope', scope,
    'level', public._scope_level(me, scope),
    'coins', (select balance from public.wallets where user_id = me),
    'equipped', (select coalesce(jsonb_object_agg(e.slot, e.item_id), '{}'::jsonb) from public.game_equipped_items e where e.user_id = me and e.game_id = scope),
    'items', (select coalesce(jsonb_agg(j order by (j->>'sort')::int, j->>'id'), '[]'::jsonb)
              from (select public._item_json(me, i) as j from public.game_items i where i.game_id = scope and i.is_active) x
              where not only_listed or (j->>'listed')::boolean));
end;
$$;

-- Puts an owned item into its slot. With scope 'global' a profile-compatible item (title, badge, frame) is shown on the profile.
create or replace function public.inventory_equip(item text, scope text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me     uuid := public._game_me();
  it     public.game_items;
  c      public.game_item_categories;
  target text;
  sl     text;
begin
  perform public._check_rate('inventory_equip');
  select * into it from public.game_items where id = item and is_active;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into c from public.game_item_categories where id = it.category_id;
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  if not exists (select 1 from public.game_item_ownership o where o.user_id = me and o.item_id = it.id) then
    raise exception 'not_owned' using errcode = 'P0001';
  end if;
  target := coalesce(scope, it.game_id);
  if target = it.game_id then
    sl := c.slot;
  elsif target = 'global' and c.global_slot is not null and it.usage_scope <> 'game_only' and 'profile' = any (it.contexts) then
    sl := c.global_slot;
  else
    raise exception 'not_compatible' using errcode = 'P0001';
  end if;
  insert into public.game_equipped_items as e (user_id, game_id, slot, item_id) values (me, target, sl, it.id)
  on conflict (user_id, game_id, slot) do update set item_id = excluded.item_id, updated_at = now();
  return jsonb_build_object('ok', true, 'scope', target, 'slot', sl, 'item', it.id);
end;
$$;

create or replace function public.inventory_unequip(scope text, slot text) returns jsonb
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare me uuid := public._game_me();
begin
  perform public._check_rate('inventory_equip');
  delete from public.game_equipped_items e where e.user_id = me and e.game_id = scope and e.slot = slot;
  return jsonb_build_object('ok', true, 'scope', scope, 'slot', slot);
end;
$$;

-- Buys an item with coins. Atomic and idempotent: one wallet lock, the same request id returns the first result, one item is never bought twice.
create or replace function public.store_purchase(item text, request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._game_me();
  it   public.game_items;
  prod public.game_store_products;
  ru   public.game_unlock_rules;
  old  public.store_purchases;
  w    jsonb;
begin
  if request is null then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  select * into old from public.store_purchases p where p.user_id = me and p.request_id = request;
  if found then
    if old.item_id <> item then raise exception 'request_conflict' using errcode = 'P0001'; end if;
    return jsonb_build_object('ok', true, 'replayed', true, 'item', old.item_id, 'price', old.price,
                              'coins', (select balance from public.wallets where user_id = me));
  end if;
  perform public._check_rate('store_purchase');
  select * into it from public.game_items i where i.id = item and i.is_active;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  select * into prod from public.game_store_products p where p.item_id = it.id;
  select * into ru from public.game_unlock_rules r where r.item_id = it.id and r.kind = 'coin';
  if prod.item_id is null or not prod.is_active or ru.id is null
     or (prod.available_from is not null and prod.available_from > now()) or (prod.available_until is not null and prod.available_until <= now()) then
    raise exception 'not_for_sale' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.game_item_ownership o where o.user_id = me and o.item_id = it.id) then
    raise exception 'already_owned' using errcode = 'P0001';
  end if;
  if public._scope_level(me, it.game_id) < ru.min_level then raise exception 'level_too_low' using errcode = 'P0001'; end if;
  w := public._wallet_apply(me, -ru.price_coins, 'store_purchase', it.game_id, 'purchase:' || request::text,
                            jsonb_build_object('item', it.id, 'request', request));
  insert into public.game_item_ownership (user_id, item_id, game_id, source, source_ref) values (me, it.id, it.game_id, 'purchase', request::text);
  insert into public.store_purchases (user_id, request_id, item_id, game_id, price) values (me, request, it.id, it.game_id, ru.price_coins);
  perform public._economy_check_unlocks(me, array[it.game_id]);  -- a bought car can complete a collection
  return jsonb_build_object('ok', true, 'replayed', false, 'item', it.id, 'price', ru.price_coins, 'coins', (w->>'balance')::bigint);
end;
$$;

-- Phase-6 name, kept: unlocks one item with coins (same error codes). A new random request id each call (the old shop had none).
create or replace function public.rewards_unlock(item text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  r := public.store_purchase(item, gen_random_uuid());
  return jsonb_build_object('ok', true, 'item', item, 'coins', (r->>'coins')::bigint);
exception when others then
  if sqlerrm = 'not_for_sale' then raise exception 'not_found' using errcode = 'P0001'; end if;
  raise;
end;
$$;

-- The caller's coin ledger, newest first, with a cursor (before = the id of the last row seen).
create or replace function public.wallet_history(lim integer default 30, before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  n  int := greatest(1, least(coalesce(lim, 30), 100));
  rows jsonb;
  w public.wallets;
begin
  select * into w from public.wallets where user_id = me;
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'amount', t.amount, 'balance_after', t.balance_after, 'type', t.type,
                                               'game_id', t.source_game_id, 'detail', t.detail, 'created_at', t.created_at) order by t.id desc), '[]'::jsonb)
    into rows
  from (select * from public.wallet_transactions x where x.user_id = me and (before is null or x.id < before) order by x.id desc limit n) t;
  return jsonb_build_object('balance', coalesce(w.balance, 0), 'total_earned', coalesce(w.total_earned, 0), 'total_spent', coalesce(w.total_spent, 0),
                            'entries', rows,
                            'next_before', case when jsonb_array_length(rows) = n then (rows->(n - 1)->>'id')::bigint end);
end;
$$;

-- ---------------------------------------------------------------------------
-- Racing: cars and paints are items now (server enforced), awards come from the engine
-- ---------------------------------------------------------------------------

-- Does this user own the car? A vehicle id without an item stays free.
create or replace function public._racing_vehicle_owned(uid uuid, vehicle text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.game_items i where i.game_id = 'racing' and i.category_id = 'racing_vehicle' and i.meta->>'vehicle_id' = vehicle)
      or exists (select 1 from public.game_items i join public.game_item_ownership o on o.item_id = i.id and o.user_id = uid
                 where i.game_id = 'racing' and i.category_id = 'racing_vehicle' and i.meta->>'vehicle_id' = vehicle);
$$;

-- As in 20261215000000_racing_rewards.sql, answered from the item tables: a paint without an item (0..7) is free.
create or replace function public._racing_paint_owned(uid uuid, paint integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.game_items i where i.game_id = 'racing' and i.category_id = 'racing_paint' and (i.meta->>'ref')::int = paint)
      or exists (select 1 from public.game_items i join public.game_item_ownership o on o.item_id = i.id and o.user_id = uid
                 where i.game_id = 'racing' and i.category_id = 'racing_paint' and (i.meta->>'ref')::int = paint);
$$;

-- As in 20261215000000_racing_rewards.sql, plus: a car the driver does not own is refused (`item_locked`).
create or replace function public.racing_set_car(room uuid, vehicle text, paint integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  r  public.game_rooms;
begin
  perform public._check_rate('racing_car');
  if vehicle is null or paint is null or not public._racing_car_ok(vehicle, paint) then
    raise exception 'invalid_settings' using errcode = 'P0001';
  end if;
  perform public._economy_ensure_user(me);
  if not public._racing_vehicle_owned(me, vehicle) or not public._racing_paint_owned(me, paint) then raise exception 'item_locked' using errcode = 'P0001'; end if;
  select * into r from public.game_rooms where id = room for share;
  if not found or r.game_id <> 'racing' then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.game_room_participants p where p.room_id = room and p.user_id = me and p.status = 'joined' and p.role = 'player') then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if r.status <> 'waiting' then raise exception 'already_started' using errcode = 'P0001'; end if;
  insert into public.racing_lobby_cars (room_id, user_id, vehicle_id, paint) values (room, me, vehicle, paint)
  on conflict (room_id, user_id) do update set vehicle_id = excluded.vehicle_id, paint = excluded.paint, updated_at = now()
  where (racing_lobby_cars.vehicle_id, racing_lobby_cars.paint) is distinct from (excluded.vehicle_id, excluded.paint);
  if found then perform public._game_emit(room, 'lobby'); end if;
end;
$$;

-- The racing award: each driver's reward goes through the one engine (the config of game 'racing' decides the numbers).
create or replace function public._racing_award() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n      int := cardinality(new.players);
  laps   int := coalesce((new.state->'settings'->>'laps')::int, 1);
  u      uuid;
  r      jsonb;
  st     text;
  place  int;
  secs   int := greatest(0, extract(epoch from (coalesce(new.completed_at, now()) - new.started_at))::int);
  car    text;
begin
  if n < 2 then return null; end if;
  foreach u in array new.players loop
    r := new.state->'runs'->u::text;
    st := r->>'status';
    place := (r->>'place')::int;
    continue when st is null or st not in ('finished', 'dnf');
    continue when st = 'finished' and place is null;
    car := (select i.id from public.game_items i where i.game_id = 'racing' and i.category_id = 'racing_vehicle' and i.meta->>'vehicle_id' = r->>'vehicle_id');
    perform public._reward_book_session(u, 'racing', new.id, 'racing', st, place, n, st = 'finished' and place = 1, laps, secs, null,
      jsonb_strip_nulls(jsonb_build_object('laps', laps, 'track', new.state->'settings'->>'track', 'mode', new.state->'settings'->>'mode', 'item_id', car,
        'friend_play', exists (select 1 from unnest(new.players) o where o <> u and public.are_friends(u, o)))));
  end loop;
  return null;
end;
$$;

-- The award for every other game: from the row `_game_finish` wrote. A failure never undoes a finished game.
create or replace function public._game_award() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  begin
    if coalesce((new.metadata->>'left')::boolean, false) then return null; end if;
    select count(*) into n from public.game_results r where r.session_id = new.session_id and not coalesce((r.metadata->>'left')::boolean, false);
    if new.rank > n then return null; end if;
    perform public._reward_book_session(new.user_id, new.game_id, new.session_id, 'game', 'finished', new.rank, n, new.outcome = 'win', 0,
                                        new.duration_seconds, new.score,
      jsonb_build_object('friend_play', exists (select 1 from public.game_results o where o.session_id = new.session_id and o.user_id <> new.user_id
                                                 and public.are_friends(new.user_id, o.user_id))));
  exception when others then
    raise warning 'game award failed for session %: %', new.session_id, sqlerrm;
  end;
  return null;
end;
$$;

-- Admin / event tools: service role only (never executable by a client).
create or replace function public.economy_event_grant(uid uuid, event_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; got text[] := '{}';
begin
  perform public._economy_ensure_user(uid);
  perform public._wallet_lock(uid);
  for r in select ru.item_id from public.game_unlock_rules ru join public.game_items i on i.id = ru.item_id
           where ru.kind = 'event' and ru.ref = event_key and i.is_active loop
    if public._item_grant(uid, r.item_id, 'event', event_key) in ('granted', 'compensated') then got := got || r.item_id; end if;
  end loop;
  return jsonb_build_object('ok', true, 'items', to_jsonb(got));
end;
$$;

create or replace function public.economy_admin_adjust(uid uuid, coins integer, reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare w jsonb;
begin
  perform public._economy_ensure_user(uid);
  w := public._wallet_apply(uid, coins, 'admin_adjustment', null, 'admin:' || gen_random_uuid()::text, jsonb_build_object('reason', left(coalesce(reason, ''), 200)));
  return w;
end;
$$;

-- Publishes a new reward config version for ONE game (the old version stays for history). service role only.
create or replace function public.game_reward_config_publish(gid text, changes jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  cur public.game_reward_configs;
  v   int;
  j   jsonb;
begin
  select * into cur from public.game_reward_configs where game_id = gid and is_active;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  v := (select max(version) from public.game_reward_configs where game_id = gid) + 1;
  j := to_jsonb(cur) || coalesce(changes, '{}'::jsonb) || jsonb_build_object('version', v, 'is_active', false, 'created_at', now());
  update public.game_reward_configs set is_active = false where game_id = gid and is_active;
  insert into public.game_reward_configs select * from jsonb_populate_record(null::public.game_reward_configs, j);
  update public.game_reward_configs set is_active = true where game_id = gid and version = v;
  return v;
end;
$$;

-- ---------------------------------------------------------------------------
-- Weekly and season progress, seasons
-- ---------------------------------------------------------------------------

create or replace function public._season_close(sid text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.seasons;
  r record;
begin
  update public.seasons set status = 'ended' where id = sid and status = 'active' returning * into s;
  if not found then return; end if;
  -- The final ranking is archived (kept forever); items and coins already earned are never touched.
  insert into public.season_results (season_id, user_id, game_id, rank, xp, wins)
  select p.season_id, p.user_id, p.game_id, (row_number() over (order by p.xp desc, p.wins desc, p.user_id))::int, p.xp, p.wins
  from public.season_progress p where p.season_id = sid and p.xp > 0
  on conflict (season_id, user_id) do nothing;
  -- Rewards by rank band, booked once per user (idempotency keys), in user-id order (the same lock order as gifts: no deadlocks).
  for r in
    select x.user_id, x.rank, w.coins, w.xp, w.item_id
    from public.season_results x join public.season_rewards w on w.season_id = x.season_id and x.rank between w.rank_from and w.rank_to
    where x.season_id = sid and x.rewarded_at is null
    order by x.user_id
  loop
    perform public._economy_ensure_user(r.user_id);
    perform public._wallet_apply(r.user_id, r.coins, 'season_reward', s.game_id, 'season:' || sid, jsonb_build_object('season', sid, 'rank', r.rank));
    perform public._xp_pair(r.user_id, s.game_id, r.xp, 'season_reward', 'season:' || sid);
    if r.item_id is not null then perform public._item_grant(r.user_id, r.item_id, 'event', 'season:' || sid); end if;
    update public.season_results set rewarded_at = now() where season_id = sid and user_id = r.user_id;
  end loop;
end;
$$;

-- Lazy lifecycle (no scheduler needed): ended seasons are closed and archived, due seasons start. Cheap when nothing is due.
create or replace function public._seasons_roll() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if not exists (select 1 from public.seasons s where (s.status = 'active' and s.ends_at <= now()) or (s.status = 'upcoming' and s.starts_at <= now() and s.ends_at > now())) then
    return;
  end if;
  if not pg_try_advisory_xact_lock(hashtextextended('economy_seasons_roll', 0)) then return; end if;
  for r in select id from public.seasons where status = 'active' and ends_at <= now() order by id loop
    perform public._season_close(r.id);
  end loop;
  update public.seasons s set status = 'active'
  where s.status = 'upcoming' and s.starts_at <= now() and s.ends_at > now()
    and not exists (select 1 from public.seasons a where a.game_id = s.game_id and a.status = 'active');
end;
$$;

-- Adds to the weekly row and the active season row of ONE scope.
create or replace function public._period_add(uid uuid, scope text, xp integer, wins integer, games integer, coins integer) returns void
language plpgsql security definer set search_path = '' as $$
declare sid text;
begin
  insert into public.weekly_progress as w (user_id, game_id, week_key, xp, wins, games, coins_earned)
  values (uid, scope, public._economy_week(public._economy_day()), xp, wins, games, coins)
  on conflict (user_id, game_id, week_key) do update set xp = w.xp + excluded.xp, wins = w.wins + excluded.wins, games = w.games + excluded.games,
    coins_earned = w.coins_earned + excluded.coins_earned;
  select s.id into sid from public.seasons s where s.game_id = scope and s.status = 'active' and s.starts_at <= now() and s.ends_at > now();
  if sid is not null then
    insert into public.season_progress as p (user_id, season_id, game_id, xp, wins, games, coins_earned) values (uid, sid, scope, xp, wins, games, coins)
    on conflict (user_id, season_id) do update set xp = p.xp + excluded.xp, wins = p.wins + excluded.wins, games = p.games + excluded.games,
      coins_earned = p.coins_earned + excluded.coins_earned;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Missions
-- ---------------------------------------------------------------------------

create or replace function public._mission_key(period text) returns text
language sql stable set search_path = '' as $$
  select case period when 'daily' then public._economy_day()::text when 'weekly' then public._economy_week(public._economy_day()) when 'once' then 'once' else 'event' end;
$$;

-- Counts an event for every active mission of this game and of the global scope. 'distinct_games' is a level (the highest value seen), the rest add up.
create or replace function public._mission_event(uid uuid, gid text, k text, amount integer, item text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare m record; key text; v int;
begin
  if amount is null or amount <= 0 then return; end if;
  for m in
    select * from public.missions x
    where x.is_active and x.kind = k and x.game_id in (gid, 'global')
      and (x.starts_at is null or x.starts_at <= now()) and (x.ends_at is null or x.ends_at > now())
      and (x.item_filter is null or x.item_filter = item)
  loop
    key := public._mission_key(m.period);
    insert into public.user_mission_progress as p (user_id, mission_id, period_key, progress, completed_at)
    values (uid, m.id, key, least(amount, m.target), case when amount >= m.target then now() end)
    on conflict (user_id, mission_id, period_key) do update set
      progress = least(m.target, case when k = 'distinct_games' then greatest(p.progress, excluded.progress) else p.progress + amount end),
      completed_at = coalesce(p.completed_at, case when (case when k = 'distinct_games' then greatest(p.progress, excluded.progress) else p.progress + amount end) >= m.target then now() end),
      updated_at = now();
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Achievements
-- ---------------------------------------------------------------------------

create or replace function public._ach_value(uid uuid, a public.achievements) returns integer
language plpgsql stable security definer set search_path = '' as $$
declare v int := 0;
begin
  case a.metric
    when 'games_played' then
      select coalesce(case when a.game_id = 'global' then sum(g.games_played) else max(g.games_played) end, 0)::int into v
        from public.game_player_progress g where g.user_id = uid and (a.game_id = 'global' or g.game_id = a.game_id);
    when 'wins' then
      select coalesce(case when a.game_id = 'global' then sum(g.wins) else max(g.wins) end, 0)::int into v
        from public.game_player_progress g where g.user_id = uid and (a.game_id = 'global' or g.game_id = a.game_id);
    when 'podiums' then
      select coalesce(case when a.game_id = 'global' then sum(g.podiums) else max(g.podiums) end, 0)::int into v
        from public.game_player_progress g where g.user_id = uid and (a.game_id = 'global' or g.game_id = a.game_id);
    when 'win_streak' then
      select coalesce(max(g.best_win_streak), 0) into v from public.game_player_progress g where g.user_id = uid and (a.game_id = 'global' or g.game_id = a.game_id);
    when 'level' then v := public._scope_level(uid, a.game_id);
    when 'play_streak' then select coalesce(max(p.best_streak), 0) into v from public.reward_profiles p where p.user_id = uid;
    when 'login_streak' then select coalesce(max(l.best_streak), 0) into v from public.daily_login_state l where l.user_id = uid;
    when 'distinct_games' then
      select count(*)::int into v from public.game_player_progress g where g.user_id = uid and g.games_played > 0;
    when 'category_owned' then
      select count(*)::int into v from public.game_item_ownership o join public.game_items i on i.id = o.item_id where o.user_id = uid and i.category_id = a.metric_ref;
    when 'item_wins' then
      select coalesce(max(u.wins), 0) into v from public.game_item_usage u where u.user_id = uid and u.item_id = a.metric_ref;
    when 'xp_total' then
      select case when a.game_id = 'global' then coalesce((select p.xp from public.reward_profiles p where p.user_id = uid), 0)
                  else coalesce((select g.xp from public.game_player_progress g where g.user_id = uid and g.game_id = a.game_id), 0) end into v;
    else v := 0;
  end case;
  return coalesce(v, 0);
end;
$$;

-- Updates progress of every not-yet-unlocked achievement of these scopes; an achievement reaching its goal is unlocked ONCE and its reward booked
-- (XP in its scope + global share, coins, item). Repeats while an unlock moved something else (a reward can raise a level).
create or replace function public._achievement_check(uid uuid, scopes text[]) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  a    public.achievements;
  v    int;
  got  text[] := '{}';
  pass int := 0;
  more boolean := true;
  done boolean;
begin
  while more and pass < 4 loop
    more := false;
    pass := pass + 1;
    for a in select x.* from public.achievements x
             where x.is_active and x.game_id = any (scopes)
               and not exists (select 1 from public.user_achievements u where u.user_id = uid and u.achievement_id = x.id and u.unlocked_at is not null)
    loop
      v := public._ach_value(uid, a);
      insert into public.user_achievements as u (user_id, achievement_id, progress) values (uid, a.id, least(v, a.goal))
      on conflict (user_id, achievement_id) do update set progress = greatest(u.progress, excluded.progress);
      if v >= a.goal then
        update public.user_achievements u set unlocked_at = now() where u.user_id = uid and u.achievement_id = a.id and u.unlocked_at is null;
        done := found;
        if done then
          got := got || a.id;
          more := true;
          perform public._xp_pair(uid, a.game_id, a.reward_xp, 'achievement_reward', a.id);
          perform public._wallet_apply(uid, a.reward_coins, 'achievement_reward', a.game_id, 'ach:' || a.id, jsonb_build_object('achievement', a.id));
          if a.reward_item is not null then perform public._item_grant(uid, a.reward_item, 'achievement', a.id); end if;
        end if;
      end if;
    end loop;
  end loop;
  return got;
end;
$$;

-- ---------------------------------------------------------------------------
-- After every booked game reward: weekly + season progress, missions, achievements, unlocks. Returns what was newly unlocked.
-- ---------------------------------------------------------------------------

create or replace function public._economy_after_reward(uid uuid, gid text, gx integer, glx integer, gc integer, won boolean, st text, ctx jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  item   text := ctx->>'item_id';
  ach    text[];
  its    text[];
  dg     int;
begin
  perform public._seasons_roll();
  perform public._period_add(uid, gid, gx, case when won then 1 else 0 end, 1, gc);
  perform public._period_add(uid, 'global', glx, case when won then 1 else 0 end, 1, gc);

  perform public._mission_event(uid, gid, 'games_played', 1, item);
  if won then perform public._mission_event(uid, gid, 'wins', 1, item); end if;
  perform public._mission_event(uid, gid, 'xp_earned', gx, item);
  if coalesce((ctx->>'friend_play')::boolean, false) then perform public._mission_event(uid, gid, 'friend_play', 1, item); end if;
  -- Different games played today, counting the one being booked (its reward_events row is written right after this call).
  select count(*)::int into dg from (select e.game_id from public.reward_events e where e.user_id = uid and e.day = public._economy_day() and e.game_id is not null
                                     union select gid) x;
  perform public._mission_event(uid, 'global', 'distinct_games', dg);

  ach := public._achievement_check(uid, array[gid, 'global']);
  its := public._economy_check_unlocks(uid, array[gid, 'global']);
  return jsonb_build_object('achievements', to_jsonb(ach), 'items', to_jsonb(its));
end;
$$;

-- ---------------------------------------------------------------------------
-- Client: missions and achievements
-- ---------------------------------------------------------------------------

create or replace function public.mission_list(scope text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  today date := public._economy_day();
begin
  return jsonb_build_object('missions', (
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'game_id', m.game_id, 'kind', m.kind, 'period', m.period, 'target', m.target, 'item_filter', m.item_filter,
        'progress', coalesce(p.progress, 0), 'completed', p.completed_at is not null, 'claimed', p.claimed_at is not null,
        'reward_xp', m.reward_xp, 'reward_coins', m.reward_coins, 'reward_item', m.reward_item,
        'starts_at', m.starts_at, 'ends_at', m.ends_at,
        'resets_at', case m.period
            when 'daily' then ((today + 1)::timestamp at time zone 'Europe/Istanbul')
            when 'weekly' then ((date_trunc('week', today::timestamp) + interval '7 days') at time zone 'Europe/Istanbul')
            else m.ends_at end)
      order by m.period, m.sort_order, m.id), '[]'::jsonb)
    from public.missions m
    left join public.user_mission_progress p on p.user_id = me and p.mission_id = m.id and p.period_key = public._mission_key(m.period)
    where m.is_active and (scope is null or m.game_id = scope)
      and (m.starts_at is null or m.starts_at <= now()) and (m.ends_at is null or m.ends_at > now())));
end;
$$;

create or replace function public.mission_claim(mission text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := public._game_me();
  m   public.missions;
  key text;
  p   public.user_mission_progress;
  its text[];
  ach text[];
begin
  perform public._check_rate('economy_claim');
  select * into m from public.missions x where x.id = mission and x.is_active
    and (x.starts_at is null or x.starts_at <= now()) and (x.ends_at is null or x.ends_at > now());
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  key := public._mission_key(m.period);
  select * into p from public.user_mission_progress x where x.user_id = me and x.mission_id = m.id and x.period_key = key for update;
  if not found or p.completed_at is null then raise exception 'not_completed' using errcode = 'P0001'; end if;
  if p.claimed_at is not null then raise exception 'already_claimed' using errcode = 'P0001'; end if;
  update public.user_mission_progress set claimed_at = now() where user_id = me and mission_id = m.id and period_key = key;
  perform public._xp_pair(me, m.game_id, m.reward_xp, 'mission_reward', m.id || ':' || key);
  perform public._wallet_apply(me, m.reward_coins, 'mission_reward', m.game_id, 'mission:' || m.id || ':' || key,
                               jsonb_build_object('mission', m.id, 'period', key));
  if m.reward_item is not null then perform public._item_grant(me, m.reward_item, 'mission', m.id); end if;
  perform public._period_add(me, m.game_id, 0, 0, 0, m.reward_coins);
  ach := public._achievement_check(me, array[m.game_id, 'global']);
  its := public._economy_check_unlocks(me, array[m.game_id, 'global']);
  return jsonb_build_object('ok', true, 'xp', m.reward_xp, 'coins', m.reward_coins, 'item', m.reward_item,
                            'achievements', to_jsonb(ach), 'items', to_jsonb(its),
                            'balance', (select balance from public.wallets where user_id = me));
end;
$$;

create or replace function public.achievement_list(scope text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public._game_me();
begin
  perform public._economy_ensure_user(me);
  return jsonb_build_object('achievements', (
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id, 'game_id', a.game_id, 'metric', a.metric, 'goal', a.goal, 'rarity', a.rarity, 'icon', a.icon,
        'progress', case when u.unlocked_at is not null then a.goal else least(a.goal, public._ach_value(me, a)) end,
        'unlocked_at', u.unlocked_at, 'reward_xp', a.reward_xp, 'reward_coins', a.reward_coins, 'reward_item', a.reward_item)
      order by (u.unlocked_at is null), a.game_id <> coalesce(scope, a.game_id), a.sort_order, a.id), '[]'::jsonb)
    from public.achievements a left join public.user_achievements u on u.user_id = me and u.achievement_id = a.id
    where a.is_active and (scope is null or a.game_id = scope)));
end;
$$;

-- ---------------------------------------------------------------------------
-- Daily login and streak (server clock, platform day = midnight Europe/Istanbul)
-- ---------------------------------------------------------------------------

create or replace function public._login_streak_for(last_day date, streak integer, today date) returns integer
language sql stable security definer set search_path = '' as $$
  -- The streak a claim today would reach: continues when at most (1 + grace) days passed, else starts again at 1.
  select case when last_day is null then 1
              when today - last_day <= 1 + coalesce(public._setting('login_grace_days'), 0) then streak + 1
              else 1 end;
$$;

create or replace function public.daily_login_status() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  today date := public._economy_day();
  s     public.daily_login_state;
  next_streak int;
  cur   int;
begin
  perform public._economy_ensure_user(me);
  select * into s from public.daily_login_state where user_id = me;
  next_streak := public._login_streak_for(s.last_day, coalesce(s.streak, 0), today);
  cur := case when s.last_day = today then s.streak when s.last_day is not null and today - s.last_day <= 1 + coalesce(public._setting('login_grace_days'), 0) then s.streak else 0 end;
  return jsonb_build_object(
    'today', today,
    'claimable', s.last_day is distinct from today,
    'streak', cur, 'best_streak', coalesce(s.best_streak, 0), 'total_days', coalesce(s.total_days, 0),
    'next_day_index', ((next_streak - 1) % 7) + 1,
    'grace_days', coalesce(public._setting('login_grace_days'), 0),
    'cycle', (select coalesce(jsonb_agg(jsonb_build_object('day_index', r.day_index, 'coins', r.coins, 'xp', r.xp, 'item', r.item_id) order by r.day_index), '[]'::jsonb)
              from public.daily_login_rewards r),
    'calendar', (select coalesce(jsonb_agg(jsonb_build_object('day', c.day, 'streak', c.streak, 'day_index', c.day_index, 'coins', c.coins, 'xp', c.xp) order by c.day desc), '[]'::jsonb)
                 from (select * from public.daily_login_claims x where x.user_id = me and x.day > today - 35 order by x.day desc limit 35) c));
end;
$$;

create or replace function public.daily_login_claim() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  today date := public._economy_day();
  s     public.daily_login_state;
  ns    int;
  idx   int;
  r     public.daily_login_rewards;
  its   text[];
  ach   text[];
begin
  perform public._check_rate('economy_claim');
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  insert into public.daily_login_state (user_id) values (me) on conflict (user_id) do nothing;
  select * into s from public.daily_login_state where user_id = me for update;
  if s.last_day = today then raise exception 'already_claimed' using errcode = 'P0001'; end if;
  ns := public._login_streak_for(s.last_day, s.streak, today);
  idx := ((ns - 1) % 7) + 1;
  select * into r from public.daily_login_rewards where day_index = idx;
  insert into public.daily_login_claims (user_id, day, streak, day_index, coins, xp, item_id) values (me, today, ns, idx, coalesce(r.coins, 0), coalesce(r.xp, 0), r.item_id);
  update public.daily_login_state set last_day = today, streak = ns, best_streak = greatest(best_streak, ns), total_days = total_days + 1, updated_at = now() where user_id = me;
  perform public._wallet_apply(me, coalesce(r.coins, 0), 'daily_login', 'global', 'login:' || today::text, jsonb_build_object('streak', ns, 'day_index', idx));
  perform public._xp_apply(me, 'global', coalesce(r.xp, 0), 'global', 'daily_login', 'login:' || today::text, null);
  if r.item_id is not null then perform public._item_grant(me, r.item_id, 'event', 'login:' || ns::text); end if;
  perform public._period_add(me, 'global', coalesce(r.xp, 0), 0, 0, coalesce(r.coins, 0));
  perform public._mission_event(me, 'global', 'login', 1);
  ach := public._achievement_check(me, array['global']);
  its := public._economy_check_unlocks(me, array['global']);
  return jsonb_build_object('ok', true, 'streak', ns, 'day_index', idx, 'coins', coalesce(r.coins, 0), 'xp', coalesce(r.xp, 0), 'item', r.item_id,
                            'achievements', to_jsonb(ach), 'items', to_jsonb(its), 'balance', (select balance from public.wallets where user_id = me));
end;
$$;

-- ---------------------------------------------------------------------------
-- Leaderboards (indexed, paged; ranks use gameplay-earned numbers only: spending, gifts and admin changes cannot move them)
-- ---------------------------------------------------------------------------

create index if not exists reward_profiles_xp_idx on public.reward_profiles (xp desc, user_id);
create index if not exists wallets_earned_play_idx on public.wallets (earned_play desc, user_id);

create or replace function public.leaderboard_get(scope text, board text default 'xp', period text default 'all', lim integer default 50, off integer default 0)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := public._game_me();
  src  text;
  col  text;
  n    int := greatest(1, least(coalesce(lim, 50), 100));
  o    int := greatest(0, coalesce(off, 0));
  wk   text := public._economy_week(public._economy_day());
  sid  text;
  entries jsonb;
  my_value bigint;
  my_rank  int;
begin
  perform public._check_rate('economy_read');
  if not exists (select 1 from public.economy_scopes s where s.id = scope) then raise exception 'not_found' using errcode = 'P0001'; end if;
  if board not in ('xp', 'wins', 'coins') or period not in ('all', 'week', 'season') then raise exception 'invalid_board' using errcode = 'P0001'; end if;
  perform public._seasons_roll();
  col := case board when 'xp' then 'xp' when 'wins' then 'wins' else 'coins_earned' end;
  if period = 'all' then
    if scope = 'global' and board = 'xp' then
      src := 'select user_id, xp::bigint as value, public._reward_level(xp) as lvl from public.reward_profiles';
    elsif scope = 'global' and board = 'coins' then
      src := 'select user_id, earned_play::bigint as value, null::int as lvl from public.wallets';
    elsif scope <> 'global' and board = 'xp' then
      src := format('select user_id, xp::bigint as value, level as lvl from public.game_player_progress where game_id = %L', scope);
    elsif scope <> 'global' and board = 'wins' then
      src := format('select user_id, wins::bigint as value, level as lvl from public.game_player_progress where game_id = %L', scope);
    else
      raise exception 'invalid_board' using errcode = 'P0001';
    end if;
  elsif period = 'week' then
    src := format('select user_id, %I::bigint as value, null::int as lvl from public.weekly_progress where game_id = %L and week_key = %L', col, scope, wk);
  else
    select s.id into sid from public.seasons s where s.game_id = scope and s.status = 'active';
    if sid is null then
      return jsonb_build_object('scope', scope, 'board', board, 'period', period, 'season', null, 'entries', '[]'::jsonb, 'me', null);
    end if;
    src := format('select user_id, %I::bigint as value, null::int as lvl from public.season_progress where season_id = %L', col, sid);
  end if;
  execute format($q$
    select coalesce(jsonb_agg(jsonb_build_object('rank', t.rank, 'user', public._game_profile(t.user_id), 'value', t.value, 'level', t.lvl) order by t.rank), '[]'::jsonb)
    from (select s.user_id, s.value, s.lvl, (%s + row_number() over (order by s.value desc, s.user_id))::int as rank
          from (select * from (%s) q where q.value > 0 order by q.value desc, q.user_id limit %s offset %s) s) t$q$, o, src, n, o) into entries;
  execute format('select value from (%s) q where q.user_id = %L', src, me) into my_value;
  if coalesce(my_value, 0) > 0 then
    execute format('select count(*) + 1 from (%s) q where q.value > %s or (q.value = %s and q.user_id < %L)', src, my_value, my_value, me) into my_rank;
  end if;
  return jsonb_build_object('scope', scope, 'board', board, 'period', period, 'season', sid, 'week', case when period = 'week' then wk end,
                            'entries', entries, 'me', case when my_rank is null then null else jsonb_build_object('rank', my_rank, 'value', my_value) end);
end;
$$;

-- The season of a scope (active, else the last one) with my progress and rank.
create or replace function public.season_info(scope text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  s  public.seasons;
  p  public.season_progress;
  rk int;
begin
  perform public._seasons_roll();
  select * into s from public.seasons x where x.game_id = scope order by (x.status = 'active') desc, x.starts_at desc limit 1;
  if not found then return jsonb_build_object('season', null); end if;
  select * into p from public.season_progress x where x.season_id = s.id and x.user_id = me;
  if s.status = 'ended' then
    select r.rank into rk from public.season_results r where r.season_id = s.id and r.user_id = me;
  elsif p.xp > 0 then
    select count(*) + 1 into rk from public.season_progress x where x.season_id = s.id and (x.xp > p.xp or (x.xp = p.xp and x.user_id < me));
  end if;
  return jsonb_build_object('season', jsonb_build_object('id', s.id, 'game_id', s.game_id, 'number', s.number, 'status', s.status, 'starts_at', s.starts_at, 'ends_at', s.ends_at),
    'me', jsonb_build_object('xp', coalesce(p.xp, 0), 'wins', coalesce(p.wins, 0), 'games', coalesce(p.games, 0), 'coins_earned', coalesce(p.coins_earned, 0), 'rank', rk),
    'rewards', (select coalesce(jsonb_agg(jsonb_build_object('rank_from', w.rank_from, 'rank_to', w.rank_to, 'coins', w.coins, 'xp', w.xp, 'item', w.item_id) order by w.rank_from), '[]'::jsonb)
                from public.season_rewards w where w.season_id = s.id));
end;
$$;

-- Service role only: ends a season now (archives the ranking, books the rewards).
create or replace function public.season_close(sid text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._season_close(sid);
end;
$$;

-- ---------------------------------------------------------------------------
-- Gifts
-- ---------------------------------------------------------------------------

create or replace function public.gift_catalog_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._game_me();
  return jsonb_build_object('gifts', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'price', g.price_coins, 'animation', g.animation, 'rarity', g.rarity) order by g.sort_order, g.id), '[]'::jsonb)
                                     from public.gift_catalog g where g.is_active));
end;
$$;

create or replace function public.gift_send(recipient uuid, gift text, request uuid, note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me  uuid := public._game_me();
  g   public.gift_catalog;
  old public.user_gifts;
  w   jsonb;
  sender_name text;
begin
  if recipient is null or recipient = me or request is null then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  if note is not null and char_length(note) > 140 then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = recipient) then raise exception 'not_found' using errcode = 'P0001'; end if;
  -- Both wallets in a fixed (id) order: two users gifting each other at the same moment cannot deadlock.
  perform public._wallet_lock(least(me, recipient));
  perform public._wallet_lock(greatest(me, recipient));
  select * into old from public.user_gifts x where x.sender_id = me and x.id = request;
  if found then
    if old.recipient_id <> recipient or old.gift_id <> gift then raise exception 'request_conflict' using errcode = 'P0001'; end if;
    return jsonb_build_object('ok', true, 'replayed', true, 'balance', (select balance from public.wallets where user_id = me));
  end if;
  perform public._check_rate('gift_send');
  select * into g from public.gift_catalog c where c.id = gift and c.is_active;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if public.is_blocked_between(me, recipient) then raise exception 'blocked' using errcode = 'P0001'; end if;
  if not public.are_friends(me, recipient) then raise exception 'not_friends' using errcode = 'P0001'; end if;
  if (select count(*) from public.user_gifts x where x.sender_id = me and x.created_at >= (public._economy_day()::timestamp at time zone 'Europe/Istanbul'))
     >= coalesce(public._setting('gift_daily_max'), 20) then
    raise exception 'gift_limit' using errcode = 'P0001';
  end if;
  w := public._wallet_apply(me, -g.price_coins, 'gift', null, 'gift:' || request::text, jsonb_build_object('gift', g.id, 'to', recipient));
  insert into public.user_gifts (sender_id, id, recipient_id, gift_id, price, note) values (me, request, recipient, g.id, g.price_coins, nullif(btrim(note), ''));
  select coalesce(p.display_name, p.username) into sender_name from public.profiles p where p.id = me;
  insert into public.notification_events (user_id, type, params, dedupe_key)
  values (recipient, 'gift_received', jsonb_build_object('sender_name', coalesce(sender_name, ''), 'gift_id', g.id, 'animation', g.animation), 'gift:' || request::text)
  on conflict (user_id, dedupe_key) do nothing;
  return jsonb_build_object('ok', true, 'replayed', false, 'price', g.price_coins, 'balance', (w->>'balance')::bigint);
end;
$$;

-- Sent and received gifts, newest first (cursor = the created_at of the last row seen).
create or replace function public.gift_history(direction text default 'all', lim integer default 30, before timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  n  int := greatest(1, least(coalesce(lim, 30), 100));
  rows jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'gift_id', x.gift_id, 'price', x.price, 'note', x.note, 'created_at', x.created_at,
           'direction', case when x.sender_id = me then 'sent' else 'received' end,
           'seen', x.seen_at is not null,
           'other', public._game_profile(case when x.sender_id = me then x.recipient_id else x.sender_id end),
           'animation', (select c.animation from public.gift_catalog c where c.id = x.gift_id)) order by x.created_at desc), '[]'::jsonb)
    into rows
  from (select * from public.user_gifts g
        where ((direction in ('all', 'sent') and g.sender_id = me) or (direction in ('all', 'received') and g.recipient_id = me))
          and (before is null or g.created_at < before)
        order by g.created_at desc limit n) x;
  return jsonb_build_object('gifts', rows, 'unseen', (select count(*) from public.user_gifts g where g.recipient_id = me and g.seen_at is null),
                            'next_before', case when jsonb_array_length(rows) = n then rows->(n - 1)->>'created_at' end);
end;
$$;

create or replace function public.gift_mark_seen() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.user_gifts set seen_at = now() where recipient_id = public._game_me() and seen_at is null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profile showcase and the public economy profile
-- ---------------------------------------------------------------------------

create or replace function public.showcase_set(items text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  mx int := coalesce(public._setting('showcase_slots'), 8);
  i  int;
  it public.game_items;
begin
  perform public._check_rate('inventory_equip');
  items := coalesce(items, '{}');
  if cardinality(items) > mx then raise exception 'too_many' using errcode = 'P0001'; end if;
  if (select count(distinct x) from unnest(items) x) <> cardinality(items) then raise exception 'invalid_request' using errcode = 'P0001'; end if;
  perform public._economy_ensure_user(me);
  perform public._wallet_lock(me);
  for i in 1 .. coalesce(cardinality(items), 0) loop
    select * into it from public.game_items x where x.id = items[i] and x.is_active;
    if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.game_item_ownership o where o.user_id = me and o.item_id = it.id) then raise exception 'not_owned' using errcode = 'P0001'; end if;
    if it.usage_scope = 'game_only' or not (it.contexts && array['profile', 'venue']::text[]) then raise exception 'not_compatible' using errcode = 'P0001'; end if;
  end loop;
  delete from public.profile_showcase where user_id = me;
  for i in 1 .. coalesce(cardinality(items), 0) loop
    insert into public.profile_showcase (user_id, slot, item_id) values (me, i - 1, items[i]);
  end loop;
  return jsonb_build_object('ok', true, 'items', to_jsonb(items));
end;
$$;

-- What anyone who may see a profile sees of its economy: levels, careers, worn title/frame/badge, showcase, rare badges. Never coins.
create or replace function public.economy_public_profile(target uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public._game_me();
  p  public.reward_profiles;
begin
  if target is distinct from me and not public.can_view_profile(target) then return null; end if;
  select * into p from public.reward_profiles where user_id = target;
  return jsonb_build_object(
    'level', public._reward_level(coalesce(p.xp, 0)), 'xp', coalesce(p.xp, 0),
    'worn', (select coalesce(jsonb_object_agg(e.slot, e.item_id), '{}'::jsonb) from public.game_equipped_items e where e.user_id = target and e.game_id = 'global'),
    'careers', (select coalesce(jsonb_agg(jsonb_build_object('game_id', g.game_id, 'level', g.level, 'xp', g.xp, 'games', g.games_played, 'wins', g.wins) order by g.xp desc), '[]'::jsonb)
                from public.game_player_progress g where g.user_id = target and g.games_played > 0),
    'showcase', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'game_id', i.game_id, 'category', i.category_id, 'rarity', i.rarity, 'meta', i.meta) order by s.slot), '[]'::jsonb)
                 from public.profile_showcase s join public.game_items i on i.id = s.item_id where s.user_id = target),
    'rare', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'rarity', i.rarity, 'meta', i.meta) order by i.rarity desc, i.id), '[]'::jsonb)
             from (select i2.* from public.game_item_ownership o join public.game_items i2 on i2.id = o.item_id
                   where o.user_id = target and i2.rarity in ('epic', 'legendary') and i2.category_id like '%badge%' limit 12) i),
    'achievements', (select count(*) from public.user_achievements a where a.user_id = target and a.unlocked_at is not null));
end;
$$;

-- ---------------------------------------------------------------------------
-- Summaries: economy_me (the hub), game_career (one game), rewards_me (phase-6 shape, kept for older app versions)
-- ---------------------------------------------------------------------------

create or replace function public._cfg_next(gid text, xp integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('level_base', coalesce(c.level_base, 50), 'level_cap', coalesce(c.level_cap, 99),
    'level', public._level_of(xp, coalesce(c.level_base, 50), coalesce(c.level_cap, 99)),
    'level_xp', public._level_xp(public._level_of(xp, coalesce(c.level_base, 50), coalesce(c.level_cap, 99)), coalesce(c.level_base, 50), coalesce(c.level_cap, 99)),
    'next_level_xp', case when public._level_of(xp, coalesce(c.level_base, 50), coalesce(c.level_cap, 99)) >= coalesce(c.level_cap, 99) then null
                          else public._level_xp(public._level_of(xp, coalesce(c.level_base, 50), coalesce(c.level_cap, 99)) + 1, coalesce(c.level_base, 50), coalesce(c.level_cap, 99)) end)
  from (select 1) d left join public.game_reward_configs c on c.game_id = gid and c.is_active;
$$;

create or replace function public.economy_me() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  p     public.reward_profiles;
  w     public.wallets;
  lvl   int;
  today date := public._economy_day();
  ls    public.daily_login_state;
begin
  perform public._economy_ensure_user(me);
  select * into p from public.reward_profiles where user_id = me;
  select * into w from public.wallets where user_id = me;
  select * into ls from public.daily_login_state where user_id = me;
  lvl := public._reward_level(p.xp);
  return jsonb_build_object(
    'wallet', jsonb_build_object('balance', w.balance, 'total_earned', w.total_earned, 'total_spent', w.total_spent),
    'global', jsonb_build_object('level', lvl, 'xp', p.xp, 'level_xp', public._reward_level_xp(lvl),
                                 'next_level_xp', case when lvl >= 99 then null else public._reward_level_xp(lvl + 1) end,
                                 'streak_days', case when p.last_race_day >= today - 1 then p.streak_days else 0 end, 'best_streak', p.best_streak),
    'careers', (select coalesce(jsonb_agg(jsonb_build_object('game_id', g.game_id, 'xp', g.xp, 'games', g.games_played, 'wins', g.wins,
                  'cfg', public._cfg_next(g.game_id, g.xp)) order by g.xp desc), '[]'::jsonb)
                from public.game_player_progress g where g.user_id = me),
    'games', (select coalesce(jsonb_agg(c.game_id order by c.game_id), '[]'::jsonb) from public.game_reward_configs c where c.is_active and c.eligible),
    'worn', (select coalesce(jsonb_object_agg(e.slot, e.item_id), '{}'::jsonb) from public.game_equipped_items e where e.user_id = me and e.game_id = 'global'),
    'login_claimable', ls.last_day is distinct from today,
    'missions_ready', (select count(*) from public.user_mission_progress x join public.missions m on m.id = x.mission_id
                       where x.user_id = me and x.completed_at is not null and x.claimed_at is null and x.period_key = public._mission_key(m.period) and m.is_active),
    'gifts_unseen', (select count(*) from public.user_gifts g where g.recipient_id = me and g.seen_at is null),
    'showcase', (select coalesce(jsonb_agg(s.item_id order by s.slot), '[]'::jsonb) from public.profile_showcase s where s.user_id = me));
end;
$$;

create or replace function public.game_career(gid text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  today date := public._economy_day();
  wk    text := public._economy_week(public._economy_day());
  g     public.game_player_progress;
  cfg   public.game_reward_configs;
  rk    int;
  wkr   public.weekly_progress;
begin
  perform public._check_rate('economy_read');
  if gid = 'global' or not exists (select 1 from public.economy_scopes s where s.id = gid) then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform public._economy_ensure_user(me);
  select * into g from public.game_player_progress x where x.user_id = me and x.game_id = gid;
  select * into cfg from public.game_reward_configs x where x.game_id = gid and x.is_active;
  select * into wkr from public.weekly_progress x where x.user_id = me and x.game_id = gid and x.week_key = wk;
  if g.xp > 0 then
    select count(*) + 1 into rk from public.game_player_progress x where x.game_id = gid and (x.xp > g.xp or (x.xp = g.xp and x.user_id < me));
  end if;
  return jsonb_build_object(
    'game_id', gid,
    'rewarded', cfg.game_id is not null and cfg.eligible,
    'progress', jsonb_build_object('xp', coalesce(g.xp, 0), 'games', coalesce(g.games_played, 0), 'wins', coalesce(g.wins, 0),
                                   'losses', greatest(coalesce(g.games_played, 0) - coalesce(g.wins, 0), 0), 'podiums', coalesce(g.podiums, 0),
                                   'win_rate', case when coalesce(g.games_played, 0) > 0 then round(100.0 * g.wins / g.games_played)::int else 0 end,
                                   'best_score', g.best_score, 'win_streak', coalesce(g.win_streak, 0), 'best_win_streak', coalesce(g.best_win_streak, 0),
                                   'last_played_at', g.last_played_at) || public._cfg_next(gid, coalesce(g.xp, 0)),
    'today', jsonb_build_object(
        'games', (select count(*) from public.reward_events e where e.user_id = me and e.game_id = gid and e.day = today and e.source in ('racing', 'game')),
        'xp', (select coalesce(sum(e.xp), 0) from public.reward_events e where e.user_id = me and e.game_id = gid and e.day = today and e.source in ('racing', 'game')),
        'coins', (select coalesce(sum(e.coins), 0) from public.reward_events e where e.user_id = me and e.game_id = gid and e.day = today and e.source in ('racing', 'game')),
        'cap', cfg.daily_reward_cap, 'xp_cap', cfg.daily_xp_cap, 'coin_cap', cfg.daily_coin_cap),
    'week', jsonb_build_object('xp', coalesce(wkr.xp, 0), 'wins', coalesce(wkr.wins, 0), 'games', coalesce(wkr.games, 0)),
    'rank', rk,
    'config_version', cfg.version,
    'items', jsonb_build_object('owned', (select count(*) from public.game_item_ownership o where o.user_id = me and o.game_id = gid),
                                'total', (select count(*) from public.game_items i where i.game_id = gid and i.is_active)),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('xp', e.xp, 'coins', e.coins, 'detail', e.detail, 'created_at', e.created_at) order by e.created_at desc), '[]'::jsonb)
               from (select * from public.reward_events x where x.user_id = me and x.game_id = gid and x.source in ('racing', 'game') order by x.created_at desc, x.id desc limit 5) e));
end;
$$;

-- The phase-6 shape (older app versions keep working): global level/XP, the wallet balance, racing counters, the legacy achievements, paints.
create or replace function public.rewards_me() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me    uuid := public._game_me();
  p     public.reward_profiles;
  w     public.wallets;
  rg    public.game_player_progress;
  today date := public._economy_day();
  lvl   int;
  gcap  int;
begin
  perform public._economy_ensure_user(me);
  select * into p from public.reward_profiles where user_id = me;
  select * into w from public.wallets where user_id = me;
  select * into rg from public.game_player_progress where user_id = me and game_id = 'racing';
  lvl := public._reward_level(p.xp);
  select max(daily_reward_cap) into gcap from public.game_reward_configs where is_active and game_id <> 'racing';
  return jsonb_build_object(
    'level', lvl, 'xp', p.xp, 'level_xp', public._reward_level_xp(lvl),
    'next_level_xp', case when lvl >= 99 then null else public._reward_level_xp(lvl + 1) end,
    'coins', w.balance, 'races', coalesce(rg.games_played, 0), 'wins', coalesce(rg.wins, 0), 'podiums', coalesce(rg.podiums, 0),
    'streak_days', case when p.last_race_day >= today - 1 then p.streak_days else 0 end, 'best_streak', p.best_streak,
    'daily_cap', coalesce((select daily_reward_cap from public.game_reward_configs where game_id = 'racing' and is_active), 20),
    'races_today', (select count(*) from public.reward_events e where e.user_id = me and e.game_id = 'racing' and e.day = today and e.source = 'racing'),
    'games', (select coalesce(sum(g.games_played), 0) from public.game_player_progress g where g.user_id = me and g.game_id <> 'racing'),
    'game_wins', (select coalesce(sum(g.wins), 0) from public.game_player_progress g where g.user_id = me and g.game_id <> 'racing'),
    'game_daily_cap', coalesce(gcap, 20),
    'games_today', (select count(*) from public.reward_events e where e.user_id = me and e.game_id <> 'racing' and e.day = today and e.source = 'game'),
    'achievements', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'progress', least(a.goal, public._ach_value(me, a)), 'goal', a.goal) order by a.sort_order), '[]'::jsonb)
                     from public.achievements a where a.id in ('first_race', 'first_win', 'podiums_10', 'races_25', 'wins_10', 'streak_7', 'level_10', 'games_10', 'game_wins_5')),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', 'racing_paint', 'ref', (i.meta->>'ref')::int,
                'level_required', coalesce((select r.min_level from public.game_unlock_rules r where r.item_id = i.id and r.kind = 'coin'), 1),
                'cost_coins', coalesce((select r.price_coins from public.game_unlock_rules r where r.item_id = i.id and r.kind = 'coin'), 0),
                'owned', exists (select 1 from public.game_item_ownership o where o.user_id = me and o.item_id = i.id)) order by i.sort_order, i.id), '[]'::jsonb)
              from public.game_items i where i.category_id = 'racing_paint'),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('source', e.source, 'xp', e.xp, 'coins', e.coins, 'detail', e.detail, 'created_at', e.created_at)
                 order by e.created_at desc, e.id desc), '[]'::jsonb)
               from (select * from public.reward_events y where y.user_id = me and y.source in ('racing', 'game') order by y.created_at desc, y.id desc limit 5) e));
end;
$$;

-- The same reward-history entry for the results screen, now with the game's own numbers (unchanged name and shape); races included so the
-- level-up / new-item feedback works for them too.
create or replace function public.game_my_reward(sid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('xp', e.xp, 'coins', e.coins, 'detail', e.detail)
  from public.reward_events e
  where e.session_id = sid and e.user_id = public._game_me() and e.source in ('game', 'racing')
  order by e.id limit 1;
$$;

-- Events attended feed the "join an event" mission.
create or replace function public._event_join_mission() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    if new.status = 'going' then perform public._mission_event(new.user_id, 'global', 'event_join', 1); end if;
  exception when others then
    raise warning 'event mission failed: %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists world_event_participants_mission on public.world_event_participants;
create trigger world_event_participants_mission after insert or update of status on public.world_event_participants
  for each row execute function public._event_join_mission();

-- ---------------------------------------------------------------------------
-- Seed: achievements, missions, login cycle, gifts, seasons
-- ---------------------------------------------------------------------------

-- The nine phase-6 achievement ids keep their meaning (racing ones belong to racing, the others are global); new ones per game.
insert into public.achievements (id, game_id, metric, metric_ref, goal, rarity, icon, reward_xp, reward_coins, reward_item, sort_order) values
  ('first_race', 'racing', 'games_played', null, 1, 'common', 'flag-outline', 20, 10, null, 10),
  ('first_win', 'racing', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'racing_badge_first_win', 20),
  ('podiums_10', 'racing', 'podiums', null, 10, 'rare', 'podium-outline', 50, 30, null, 30),
  ('races_25', 'racing', 'games_played', null, 25, 'rare', 'car-sport-outline', 50, 30, null, 40),
  ('wins_10', 'racing', 'wins', null, 10, 'epic', 'medal-outline', 100, 80, 'racing_wheels_gold', 50),
  ('racing_races_100', 'racing', 'games_played', null, 100, 'epic', 'speedometer-outline', 150, 100, 'racing_livery_carbon', 60),
  ('racing_win_streak_5', 'racing', 'win_streak', null, 5, 'epic', 'flame-outline', 120, 80, 'racing_badge_streak', 70),
  ('racing_car_wins_20', 'racing', 'item_wins', 'racing_car_nomad_x', 20, 'epic', 'car-outline', 150, 100, null, 80),
  ('racing_level_10', 'racing', 'level', null, 10, 'rare', 'star-outline', 80, 50, null, 90),
  ('racing_garage_complete', 'racing', 'category_owned', 'racing_vehicle', 5, 'legendary', 'albums-outline', 300, 250, null, 100),
  ('trivia_first_win', 'trivia', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'trivia_badge_winner', 10),
  ('trivia_wins_10', 'trivia', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, null, 20),
  ('trivia_games_25', 'trivia', 'games_played', null, 25, 'rare', 'help-circle-outline', 80, 50, null, 30),
  ('memory_first_win', 'memory', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'memory_badge_winner', 10),
  ('memory_wins_10', 'memory', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, null, 20),
  ('word_chain_first_win', 'word_chain', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'word_chain_badge_winner', 10),
  ('word_chain_wins_10', 'word_chain', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, null, 20),
  ('subway_first_win', 'subway', 'wins', null, 1, 'common', 'trophy-outline', 30, 20, 'subway_badge_winner', 10),
  ('subway_wins_10', 'subway', 'wins', null, 10, 'rare', 'medal-outline', 100, 60, null, 20),
  ('streak_7', 'global', 'play_streak', null, 7, 'rare', 'flame-outline', 80, 50, null, 10),
  ('level_10', 'global', 'level', null, 10, 'rare', 'star-outline', 80, 50, null, 20),
  ('games_10', 'global', 'games_played', null, 10, 'common', 'game-controller-outline', 40, 25, null, 30),
  ('game_wins_5', 'global', 'wins', null, 5, 'common', 'ribbon-outline', 40, 25, null, 40),
  ('global_distinct_games_3', 'global', 'distinct_games', null, 3, 'rare', 'apps-outline', 60, 40, null, 50),
  ('global_wins_25', 'global', 'wins', null, 25, 'epic', 'medal-outline', 150, 120, 'global_frame_champion', 60),
  ('global_level_25', 'global', 'level', null, 25, 'epic', 'star-outline', 200, 150, null, 70),
  ('login_streak_7', 'global', 'login_streak', null, 7, 'rare', 'calendar-outline', 80, 60, 'global_badge_loyal', 80),
  ('login_streak_30', 'global', 'login_streak', null, 30, 'legendary', 'calendar-outline', 300, 300, null, 90)
on conflict (id) do update set game_id = excluded.game_id, metric = excluded.metric, metric_ref = excluded.metric_ref, goal = excluded.goal,
  rarity = excluded.rarity, icon = excluded.icon, reward_xp = excluded.reward_xp, reward_coins = excluded.reward_coins,
  reward_item = excluded.reward_item, sort_order = excluded.sort_order;

insert into public.missions (id, game_id, kind, period, target, item_filter, reward_xp, reward_coins, sort_order) values
  ('daily_play_game', 'global', 'games_played', 'daily', 1, null, 20, 10, 10),
  ('daily_two_games', 'global', 'distinct_games', 'daily', 2, null, 30, 15, 20),
  ('daily_friend_game', 'global', 'friend_play', 'daily', 1, null, 30, 20, 30),
  ('daily_join_event', 'global', 'event_join', 'daily', 1, null, 25, 15, 40),
  ('daily_login', 'global', 'login', 'daily', 1, null, 10, 5, 50),
  ('weekly_play_10', 'global', 'games_played', 'weekly', 10, null, 100, 60, 60),
  ('weekly_win_3', 'global', 'wins', 'weekly', 3, null, 100, 60, 70),
  ('racing_daily_3', 'racing', 'games_played', 'daily', 3, null, 40, 20, 10),
  ('racing_daily_win', 'racing', 'wins', 'daily', 1, null, 50, 30, 20),
  ('racing_daily_nomad', 'racing', 'games_played', 'daily', 1, 'racing_car_nomad_x', 30, 15, 30),
  ('racing_weekly_10', 'racing', 'games_played', 'weekly', 10, null, 120, 80, 40),
  ('trivia_daily_win', 'trivia', 'wins', 'daily', 1, null, 40, 25, 10),
  ('trivia_daily_3', 'trivia', 'games_played', 'daily', 3, null, 40, 20, 20),
  ('memory_daily_3', 'memory', 'games_played', 'daily', 3, null, 40, 20, 10),
  ('word_chain_daily_3', 'word_chain', 'games_played', 'daily', 3, null, 40, 20, 10),
  ('subway_daily_3', 'subway', 'games_played', 'daily', 3, null, 40, 20, 10)
on conflict (id) do update set game_id = excluded.game_id, kind = excluded.kind, period = excluded.period, target = excluded.target,
  item_filter = excluded.item_filter, reward_xp = excluded.reward_xp, reward_coins = excluded.reward_coins, sort_order = excluded.sort_order;

insert into public.daily_login_rewards (day_index, coins, xp) values
  (1, 10, 20), (2, 15, 20), (3, 20, 30), (4, 25, 30), (5, 30, 40), (6, 40, 40), (7, 100, 100)
on conflict (day_index) do nothing;

insert into public.gift_catalog (id, price_coins, animation, rarity, sort_order) values
  ('gift_rose', 10, 'pop', 'common', 10), ('gift_heart', 20, 'float', 'common', 20), ('gift_trophy', 50, 'sparkle', 'rare', 30),
  ('gift_star', 100, 'burst', 'epic', 40), ('gift_crown', 250, 'rain', 'legendary', 50)
on conflict (id) do nothing;

-- Season 1 (global and racing): the mechanics are ready; these two start now, the others are added when the owner decides.
insert into public.seasons (id, game_id, number, starts_at, ends_at, status) values
  ('socialhub_s1', 'global', 1, '2026-12-01T00:00:00+03', '2027-03-01T00:00:00+03', 'active'),
  ('racing_s1', 'racing', 1, '2026-12-01T00:00:00+03', '2027-03-01T00:00:00+03', 'active')
on conflict (id) do nothing;
insert into public.season_rewards (season_id, rank_from, rank_to, coins, xp) values
  ('socialhub_s1', 1, 1, 1000, 500), ('socialhub_s1', 2, 3, 500, 250), ('socialhub_s1', 4, 10, 250, 100), ('socialhub_s1', 11, 50, 100, 50),
  ('racing_s1', 1, 1, 800, 400), ('racing_s1', 2, 3, 400, 200), ('racing_s1', 4, 10, 200, 100), ('racing_s1', 11, 50, 80, 40)
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Grants: clients may call ONLY the functions in the second list (all SECURITY DEFINER, empty search_path, auth.uid()).
-- Every new function is revoked from public/anon/authenticated by its exact signature first (Supabase grants EXECUTE by default).
-- ---------------------------------------------------------------------------

do $$
declare
  internal text[] := array[
    'public._economy_scope_sync()', 'public._economy_day()', 'public._economy_week(date)', 'public._level_xp(integer,integer,integer)',
    'public._level_of(integer,integer,integer)', 'public._setting(text)',
    'public._reward_calc(jsonb,text,integer,integer,boolean,integer,boolean)', 'public._wallet_lock(uuid)', 'public._economy_ensure_user(uuid)',
    'public._wallet_apply(uuid,integer,text,text,text,jsonb)', 'public._xp_apply(uuid,text,integer,text,text,text,integer)',
    'public._xp_pair(uuid,text,integer,text,text)', 'public._scope_level(uuid,text)', 'public._has_achievement(uuid,text)',
    'public._rule_state(uuid,public.game_unlock_rules,text)', 'public._item_grant(uuid,text,text,text)', 'public._economy_check_unlocks(uuid,text[])',
    'public._reward_book_session(uuid,text,uuid,text,text,integer,integer,boolean,integer,integer,integer,jsonb)',
    'public._item_json(uuid,public.game_items)', 'public._racing_vehicle_owned(uuid,text)', 'public._racing_paint_owned(uuid,integer)',
    'public._racing_award()', 'public._game_award()', 'public._season_close(text)', 'public._seasons_roll()',
    'public._period_add(uuid,text,integer,integer,integer,integer)', 'public._mission_key(text)', 'public._mission_event(uuid,text,text,integer,text)',
    'public._ach_value(uuid,public.achievements)', 'public._achievement_check(uuid,text[])',
    'public._economy_after_reward(uuid,text,integer,integer,integer,boolean,text,jsonb)', 'public._login_streak_for(date,integer,date)',
    'public._cfg_next(text,integer)', 'public._event_join_mission()',
    'public.economy_event_grant(uuid,text)', 'public.economy_admin_adjust(uuid,integer,text)', 'public.game_reward_config_publish(text,jsonb)',
    'public.season_close(text)'];
  service text[] := array['public.economy_event_grant(uuid,text)', 'public.economy_admin_adjust(uuid,integer,text)',
    'public.game_reward_config_publish(text,jsonb)', 'public.season_close(text)'];
  clients text[] := array[
    'public.economy_items(text,boolean)', 'public.inventory_equip(text,text)', 'public.inventory_unequip(text,text)', 'public.store_purchase(text,uuid)',
    'public.rewards_unlock(text)', 'public.wallet_history(integer,bigint)', 'public.racing_set_car(uuid,text,integer)', 'public.mission_list(text)',
    'public.mission_claim(text)', 'public.achievement_list(text)', 'public.daily_login_status()', 'public.daily_login_claim()',
    'public.leaderboard_get(text,text,text,integer,integer)', 'public.season_info(text)', 'public.gift_catalog_list()',
    'public.gift_send(uuid,text,uuid,text)', 'public.gift_history(text,integer,timestamp with time zone)', 'public.gift_mark_seen()',
    'public.showcase_set(text[])', 'public.economy_public_profile(uuid)', 'public.economy_me()', 'public.game_career(text)', 'public.rewards_me()',
    'public.game_my_reward(uuid)'];
  f text;
begin
  foreach f in array internal || clients loop
    execute format('revoke execute on function %s from public, anon, authenticated', f::regprocedure);
  end loop;
  foreach f in array clients loop
    execute format('grant execute on function %s to authenticated', f::regprocedure);
  end loop;
  foreach f in array service loop
    execute format('grant execute on function %s to service_role', f::regprocedure);
  end loop;
end $$;
