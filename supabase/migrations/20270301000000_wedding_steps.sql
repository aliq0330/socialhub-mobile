-- How long two steps of the wedding take (owner's decision, 2026-12-28): the couple walks to the table, sits down and signs one after the other (32 seconds instead
-- of 9); a kiss, and the registrar shakes hands with both (19 instead of 10); the first dance (52 instead of 50). src/features/places/engine/ceremony.ts has the same list.
-- Rollback: supabase/rollback/20270301000000_wedding_steps.down.sql
create or replace function public._wedding_seconds(step text) returns integer language sql immutable set search_path = '' as $$
  select case step when 'entrance' then 24 when 'speech' then 14 when 'yes_a' then 6 when 'yes_b' then 6 when 'witness' then 25 when 'sign' then 32 when 'pronounce' then 19
                   when 'dance' then 52 when 'bouquet' then 14 when 'photo' then 20 when 'ask_a' then 120 when 'ask_b' then 120 end;
$$;
revoke all on function public._wedding_seconds(text) from public, anon, authenticated;
