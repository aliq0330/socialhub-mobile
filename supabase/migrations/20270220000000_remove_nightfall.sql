-- NIGHTFALL leaves the app at the owner's request (2026-12-28): the game, its store, missions, achievements and reward numbers.
-- On the day this was written production held no room, match, purchase, coin or XP entry of it. Should there be one after all, nobody loses what
-- they earned or bought: then the game is only switched off and its rows stay.
-- Safe to run twice. Rollback: supabase/rollback/20270220000000_remove_nightfall.down.sql.

do $$
declare
  gid  constant text := 'nightfall';
  used boolean;
begin
  delete from public.game_matchmaking_queue where game_id = gid;
  used := exists (select 1 from public.game_rooms where game_id = gid)
       or exists (select 1 from public.game_sessions where game_id = gid)
       or exists (select 1 from public.game_results where game_id = gid)
       or exists (select 1 from public.game_item_ownership where game_id = gid)
       or exists (select 1 from public.game_equipped_items where game_id = gid)
       or exists (select 1 from public.game_item_usage where game_id = gid)
       or exists (select 1 from public.store_purchases where game_id = gid)
       or exists (select 1 from public.reward_events where game_id = gid)
       or exists (select 1 from public.wallet_transactions where source_game_id = gid)
       or exists (select 1 from public.xp_transactions where game_id = gid or source_game_id = gid)
       or exists (select 1 from public.game_player_progress where game_id = gid)
       or exists (select 1 from public.weekly_progress where game_id = gid)
       or exists (select 1 from public.season_progress where game_id = gid)
       or exists (select 1 from public.season_results where game_id = gid)
       or exists (select 1 from public.user_mission_progress p join public.missions m on m.id = p.mission_id where m.game_id = gid)
       or exists (select 1 from public.user_achievements u join public.achievements a on a.id = u.achievement_id where a.game_id = gid)
       or exists (select 1 from public.place_spots where game_id = gid)
       or exists (select 1 from public.place_records where game_id = gid);

  if used then
    update public.games set is_active = false where id = gid;
    update public.missions set is_active = false where game_id = gid;
    update public.achievements set is_active = false where game_id = gid;
    update public.game_items set is_active = false where game_id = gid;
    update public.game_reward_configs set is_active = false where game_id = gid;
    raise notice 'NIGHTFALL was played or bought here: switched off, rows kept';
    return;
  end if;

  delete from public.economy_flags where game_id = gid;
  delete from public.missions where game_id = gid;
  delete from public.achievements where game_id = gid;
  delete from public.game_items where game_id = gid; -- its products and ways to get it go with it
  delete from public.game_item_categories where game_id = gid;
  delete from public.game_reward_configs where game_id = gid;
  delete from public.games where id = gid;
  delete from public.economy_scopes where id = gid;
end $$;
