-- Undoes 20270306000000_feature_switches.sql. Games that were closed or open to the staff only are open again; modules stay as they are.
drop trigger if exists game_rooms_a_open on public.game_rooms;
drop trigger if exists game_rooms_a_again on public.game_rooms;
drop trigger if exists game_queue_a_open on public.game_matchmaking_queue;
drop function if exists public.admin_set_game(text, text, text);
drop function if exists public.admin_set_feature(text, boolean, text);
drop function if exists public.admin_features();
drop function if exists public._switch_note(jsonb, text, text);
drop function if exists public._switchboard();
drop function if exists public._switches();
drop function if exists public._games_tidy();
drop function if exists public._game_queue_open();
drop function if exists public._game_room_open();
create or replace function public.game_catalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'category', g.category, 'version', g.version, 'min_players', g.min_players, 'max_players', g.max_players,
    'supports_teams', g.supports_teams, 'supports_spectators', g.supports_spectators, 'estimated_minutes', g.estimated_minutes,
    'icon', g.icon, 'sort_order', g.sort_order, 'manifest', g.manifest, 'created_at', g.created_at,
    'open_rooms', (select count(*) from public.game_rooms r where r.game_id = g.id and r.status = 'waiting' and r.visibility = 'public'
                     and r.last_activity_at > now() - interval '2 hours'),
    'playing_now', (select count(*) from public.game_room_participants p join public.game_rooms r on r.id = p.room_id
                     where r.game_id = g.id and r.status = 'in_progress' and p.status = 'joined' and p.last_seen_at > now() - interval '2 minutes'),
    'plays_7d', (select count(distinct x.session_id) from public.game_results x where x.game_id = g.id and x.created_at > now() - interval '7 days'),
    'my_last_played_at', (select max(x.created_at) from public.game_results x where x.game_id = g.id and x.user_id = (select auth.uid()))
  ) order by g.sort_order, g.id), '[]'::jsonb)
  from public.games g where g.is_active;
$$;
create or replace function public.app_gate() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.value from public.app_config c where c.key = 'app_gate'), '{}'::jsonb);
$$;
drop function if exists public._game_open(text, uuid);
drop function if exists public._is_crew(uuid);
update public.app_config set value = value - 'games' - 'notes' where key = 'app_gate';
comment on table public.app_config is
  'Remote configuration read by the app through public.app_gate(). No client access to the table itself; edit it with SQL only.';
