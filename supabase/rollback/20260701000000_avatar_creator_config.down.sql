-- Rollback of 20260701000000_avatar_creator_config.sql: removes only the creator column (its grants go with it).
-- Data loss: every saved 3D creator look. The 2D avatar columns are untouched.
alter table public.avatars drop constraint if exists avatars_creator_config_valid;
alter table public.avatars drop column if exists creator_config;
