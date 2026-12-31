-- Takes 20270317000000_match_panel.sql back. The numbers an admin set stay until 20270316000000_quick_halls is taken back too.
drop function if exists public.admin_set_match(text, jsonb);
drop function if exists public.admin_match(int);
drop function if exists public._hall_numbers(text);
drop function if exists public._hall_standard(text);
