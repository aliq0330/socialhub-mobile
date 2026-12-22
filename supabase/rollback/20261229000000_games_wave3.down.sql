-- Rollback of 20261229000000_games_wave3.sql: the two games disappear from the catalogue and the drawing topic is closed. Rows that rooms, results
-- and ledgers point to are kept.
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute 'drop policy if exists sketch_draw_receive on realtime.messages';
    execute 'drop policy if exists sketch_draw_send on realtime.messages';
  end if;
end;
$$;
drop function if exists public.can_use_draw_topic(text, boolean);
update public.games set is_active = false where id in ('vampire', 'sketch');
update public.game_reward_configs set is_active = false where game_id in ('vampire', 'sketch');
