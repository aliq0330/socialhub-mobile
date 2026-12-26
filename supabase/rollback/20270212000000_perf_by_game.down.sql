-- Undoes 20270212000000_perf_by_game.sql. Samples already kept stay (they are deleted after 180 days like all analytics).
drop function if exists public.admin_perf_summary(integer);
update public.analytics_schema set props = array['area', 'fps', 'ms'], note = 'sampled frame rate / timing of a screen' where name = 'perf_sample';
