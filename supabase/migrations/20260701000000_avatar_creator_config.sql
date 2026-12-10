-- SocialHub: 3D avatar creator settings (Phase "Avatar Creator 3D").
-- Adds ONE nullable jsonb column to public.avatars: the creator's settings document (body/face morph values, height, colours,
-- hair/beard/clothing item ids, expression, idle clip, character name). Never geometry: the 3D model is rebuilt from the
-- bundled base models + this JSON (docs/AVATAR-CREATOR.md).
--
-- Additive and safe for clients that do not know the column (they never send it; NULL means "no 3D look yet").
-- Row Level Security of public.avatars is unchanged: owners write their own row only; readers see it under the existing
-- avatars_select policy, like every other avatar column. Only the column grants are extended.
-- Rollback: supabase/rollback/20260701000000_avatar_creator_config.down.sql. Verification: supabase/verification/local_avatar_creator.py.

alter table public.avatars add column if not exists creator_config jsonb;

alter table public.avatars drop constraint if exists avatars_creator_config_valid;
alter table public.avatars add constraint avatars_creator_config_valid check (
  creator_config is null
  or (
    jsonb_typeof(creator_config) = 'object'
    and octet_length(creator_config::text) <= 20000
    and coalesce(creator_config ->> 'schemaVersion', '') ~ '^[0-9]{1,3}$'
    and coalesce(creator_config ->> 'sex', '') in ('male', 'female')
  )
);

comment on column public.avatars.creator_config is
  '3D avatar creator settings (versioned JSON: schemaVersion, sex, baseModel, morphs, heightCm, appearance, hair, beard, clothing, expression, name). NULL = not created yet.';

-- Column privileges: the owner may write the new column (RLS still limits it to the own row).
grant insert (creator_config) on public.avatars to authenticated;
grant update (creator_config) on public.avatars to authenticated;
