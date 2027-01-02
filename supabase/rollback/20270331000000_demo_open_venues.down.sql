-- Undo of 20270331000000_demo_open_venues.sql: the loader writes its venues unchanged again. Rows that were moved stay where they are (they still work);
-- an admin's "Tarihleri yenileyerek baştan yükle" writes them anew.
do $do$
declare src text := pg_get_functiondef('public._demo_load()'::regprocedure);
begin
  src := replace(src, 'case when public._demo_venue(r.venue) = r.venue then r.venue end', 'r.venue');
  src := replace(src, 'public._demo_venue(r.venue)', 'r.venue');
  execute src;
end $do$;
drop function if exists public._demo_venue(text);
