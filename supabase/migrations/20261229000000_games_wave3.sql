-- Referee games, wave 3 (docs/GAME-REFEREE.md): Vampir Köylü and Çiz ve Tahmin Et, and the live drawing topic of the latter.
-- Rollback: supabase/rollback/20261229000000_games_wave3.down.sql.

insert into public.games (id, category, version, min_players, max_players, supports_teams, supports_spectators, estimated_minutes, icon, sort_order, manifest) values
  ('vampire', 'social', '1.0.0', 3, 12, false, true, 15, 'moon-outline', 130,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": false, "referee": true,
     "settings": [{"key": "seats", "kind": "choice", "options": [0, 6, 8, 10, 12], "default": 8},
                  {"key": "roles", "kind": "choice", "options": ["classic", "full"], "default": "full"},
                  {"key": "reveal", "kind": "choice", "options": ["on", "off"], "default": "on"},
                  {"key": "seconds", "kind": "number", "min": 45, "max": 180, "default": 90}]}'),
  ('sketch', 'party', '1.0.0', 2, 8, false, true, 12, 'brush-outline', 140,
   '{"multiplayer": true, "requiresRealtime": true, "requiresVenue": false, "hiddenInformation": true, "turnBased": false, "referee": true,
     "settings": [{"key": "lang", "kind": "choice", "options": ["tr", "en"], "default": "tr"},
                  {"key": "words", "kind": "choice", "options": ["easy", "mixed", "hard"], "default": "mixed"},
                  {"key": "rounds", "kind": "choice", "options": [1, 2, 3], "default": 2},
                  {"key": "seconds", "kind": "number", "min": 50, "max": 120, "default": 80}]}')
on conflict (id) do nothing;

-- The same reward policy as the other room games (docs/GAME-REWARDS.md, RULES.md L.3).
insert into public.game_reward_configs (game_id, version, is_active, participation_xp, win_xp, rank_xp, unit_xp, first_day_xp, dnf_xp,
                                        coin_participation, coin_win, coin_rank, min_players, min_play_seconds, daily_reward_cap, global_xp_percent, note)
select g.id, 1, true, 25, 40, 15, 0, 25, 0, 8, 12, 4, 2, 60, 20, 100, 'referee games: 25 + 15 per player behind + 40 win + 25 first game of the day'
from public.games g where g.id in ('vampire', 'sketch')
on conflict (game_id, version) do nothing;

-- Live drawing: `game:<room id>:draw:<user id>`. Only that user sends, and only as a player of an open sketch room; the joined people of the room
-- (spectators too) receive. The lines decide nothing: words, guesses and points are the referee's.
create or replace function public.can_use_draw_topic(topic text, sending boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^game:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:draw:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then (not sending or substr(topic, 48) = (select auth.uid())::text)
        and exists (select 1 from public.game_room_participants p join public.game_rooms r on r.id = p.room_id
                    where p.room_id = substr(topic, 6, 36)::uuid and p.user_id = (select auth.uid()) and p.status = 'joined'
                      and (not sending or p.role = 'player') and r.game_id = 'sketch' and r.status in ('waiting', 'in_progress'))
    else false
  end;
$$;
revoke execute on function public.can_use_draw_topic(text, boolean) from public, anon;
grant execute on function public.can_use_draw_topic(text, boolean) to authenticated;

do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists sketch_draw_receive on realtime.messages';
    execute $p$create policy sketch_draw_receive on realtime.messages for select to authenticated
      using (public.can_use_draw_topic((select realtime.topic()), false))$p$;
    execute 'drop policy if exists sketch_draw_send on realtime.messages';
    execute $p$create policy sketch_draw_send on realtime.messages for insert to authenticated
      with check (public.can_use_draw_topic((select realtime.topic()), true))$p$;
  end if;
end;
$$;
