-- Takes 20270209000000_nightfall_rooms.sql back. The rows stay, switched off: finished matches point to them. Running matches end without a result.
select public._game_cancel(s.id) from public.game_sessions s where s.game_id = 'nightfall' and s.status = 'in_progress';
update public.game_rooms set status = 'cancelled', updated_at = now() where game_id = 'nightfall' and status = 'waiting';
update public.game_matchmaking_queue set status = 'cancelled' where game_id = 'nightfall' and status = 'waiting';
update public.missions set is_active = false where game_id = 'nightfall';
update public.achievements set is_active = false where game_id = 'nightfall';
update public.game_reward_configs set is_active = false where game_id = 'nightfall';
update public.games set is_active = false where id = 'nightfall';
