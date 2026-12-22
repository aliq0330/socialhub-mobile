-- Undo 20261226000000_demo_content.sql: removes every demo account with its content, then the functions.
-- The owner's admin role stays: it is a decision about a person, not about demo content. To take it back:
--   delete from public.platform_staff where user_id = '<user id>';
do $$ begin
  if to_regprocedure('public._demo_remove()') is not null then perform public._demo_remove(); end if;
end $$;
drop function if exists public.admin_demo_status();
drop function if exists public.admin_demo_load();
drop function if exists public.admin_demo_remove();
drop function if exists public._demo_load();
drop function if exists public._demo_remove();
drop function if exists public._demo_counts();
drop function if exists public._is_demo(uuid);
drop function if exists public._demo_id(integer);
