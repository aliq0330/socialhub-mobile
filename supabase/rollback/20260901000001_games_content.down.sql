-- Rollback of 20260901000001_games_content.sql: removes the seeded questions and dictionary (tables stay; the schema rollback drops them).
delete from public.game_words where true;
delete from public.game_trivia_questions where true;
