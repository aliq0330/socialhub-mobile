-- Phase 5: remember which language an account has CHOSEN (Turkish / English).
--
-- `user_settings.language` already exists (Phase 2) but has defaulted to 'en' for everyone, so it cannot tell
-- "the user picked English" from "nobody picked anything". `language_chosen_at` records the moment of an explicit
-- choice. It stays NULL until the user picks a language in Settings.
--
-- Sync rule used by the app (docs/I18N-ARCHITECTURE.md): explicit user choice > device language > Turkish.
--   * language_chosen_at IS NOT NULL  -> the account's `language` wins on every device after sign-in.
--   * language_chosen_at IS NULL      -> each device follows its own device language (and may upload a local explicit choice).
--
-- Additive and idempotent: one nullable column, no data rewrite. Row Level Security is unchanged: the owner-only
-- select / insert / update policies from Phase 2 already cover the whole row. Only the COLUMN GRANTS need to name the new column.

alter table public.user_settings
  add column if not exists language_chosen_at timestamptz;

comment on column public.user_settings.language_chosen_at is
  'When the user explicitly chose `language` in the app. NULL = never chosen (the app follows the device language).';

-- `language` is a BCP-47-like tag such as tr or en. Keep the Phase 2 pattern check; the app only ever writes supported languages.
-- A choice time without a language cannot happen (language is NOT NULL), so no extra constraint is needed.

grant select on public.user_settings to authenticated;
grant insert (user_id, theme, language, language_chosen_at, notification_preferences) on public.user_settings to authenticated;
grant update (theme, language, language_chosen_at, notification_preferences) on public.user_settings to authenticated;
