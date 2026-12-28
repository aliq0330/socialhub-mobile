-- Undo of 20270301000000_wedding_steps.sql: the steps of the wedding are as long as in 20270217000000_weddings.sql again.
create or replace function public._wedding_seconds(step text) returns integer language sql immutable set search_path = '' as $$
  select case step when 'entrance' then 24 when 'speech' then 14 when 'yes_a' then 6 when 'yes_b' then 6 when 'witness' then 25 when 'sign' then 9 when 'pronounce' then 10
                   when 'dance' then 50 when 'bouquet' then 14 when 'photo' then 20 when 'ask_a' then 120 when 'ask_b' then 120 end;
$$;
revoke all on function public._wedding_seconds(text) from public, anon, authenticated;
