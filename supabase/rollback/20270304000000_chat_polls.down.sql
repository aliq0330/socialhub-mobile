-- Undoes 20270304000000_chat_polls.sql. The votes are lost; the messages stay as text with the question and the answers.
drop function if exists public.close_poll(uuid);
drop function if exists public.vote_poll(uuid, integer[]);
drop function if exists public._poll_moved(uuid);
drop function if exists public.create_poll(uuid, text, text[], boolean, uuid);
drop function if exists public.poll_state(uuid);
drop table if exists public.poll_votes;
drop table if exists public.polls;
delete from public.chat_limits where action in ('poll_create', 'poll_vote');
