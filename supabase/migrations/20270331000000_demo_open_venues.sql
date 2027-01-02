-- Sample content no longer names a venue that was taken away (`venue_doors.open = false`, 20270215000000_open_rooms.sql): four sample events led to
-- "this venue is closed", and posts carried the names of closed venues (docs/DEMO-CONTENT.md).
--   Events move to an open venue that fits them; posts simply lose the venue. Only the rows of the sample accounts (`_is_demo`) are touched.
-- May be applied again. Undo: supabase/rollback/20270331000000_demo_open_venues.down.sql

create or replace function public._demo_venue(venue text) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not exists (select 1 from public.venue_doors d where d.venue_id = venue and not d.open) then venue
    when venue = 'festival' then 'nightclub'
    when venue in ('courtroom', 'stadium') then 'game-arcade'
    else 'cafe' end
$$;
revoke all on function public._demo_venue(text) from public, anon, authenticated;

-- The loader keeps its text; only the two places that write a venue change.
do $do$
declare
  src text := pg_get_functiondef('public._demo_load()'::regprocedure);
  post_old constant text := 'end, r.venue, at);';
  event_old constant text := 'r.kind, r.category, r.venue, at,';
begin
  if position('_demo_venue' in src) > 0 then return; end if;
  if position(post_old in src) = 0 or position(event_old in src) = 0 then raise exception '_demo_load has another shape than expected'; end if;
  src := replace(src, post_old, 'end, case when public._demo_venue(r.venue) = r.venue then r.venue end, at);');
  src := replace(src, event_old, 'r.kind, r.category, public._demo_venue(r.venue), at,');
  execute src;
end $do$;

update public.world_events set venue_id = public._demo_venue(venue_id)
 where public._is_demo(owner_id) and public._demo_venue(venue_id) <> venue_id;
update public.posts set venue_id = null
 where public._is_demo(author_id) and venue_id is not null and public._demo_venue(venue_id) <> venue_id;
