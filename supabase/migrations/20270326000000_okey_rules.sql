-- 101 Okey by its real rules (docs/OKEY.md): two new choices of a room, extra penalties and the -101 for a record opening, both off by default;
-- and a quick match of Okey is always one hand. The rules themselves are in the game's engine, not here.
-- `manifest.quickWith`: settings every quick match of a game has beside the one people choose (`quickBy`); a room of one's own keeps its default.
-- Safe to run twice. Rollback: supabase/rollback/20270326000000_okey_rules.down.sql.

update public.games set manifest = manifest || jsonb_build_object(
  'quickWith', '{"hands": 1}'::jsonb,
  'settings', '[{"key": "mode", "kind": "choice", "options": ["classic", "e101"], "default": "classic"},
                {"key": "sides", "kind": "choice", "options": ["single", "pairs"], "default": "single"},
                {"key": "fold", "kind": "choice", "options": ["off", "on"], "default": "off", "only": {"key": "mode", "is": "e101"}},
                {"key": "penalty", "kind": "choice", "options": ["normal", "extra"], "default": "normal", "only": {"key": "mode", "is": "e101"}},
                {"key": "record", "kind": "choice", "options": ["off", "on"], "default": "off", "only": {"key": "mode", "is": "e101"}},
                {"key": "assist", "kind": "choice", "options": ["off", "on"], "default": "on"},
                {"key": "hands", "kind": "choice", "options": [1, 3, 5], "default": 3},
                {"key": "bots", "kind": "choice", "options": ["easy", "medium", "hard"], "default": "medium"}]'::jsonb)
where id = 'okey';

-- What somebody asked for, as a piece of the room's settings: {"mode": "e101", "hands": 1}; {} for games without such a choice. Nothing chosen = the default.
create or replace function public._game_wish(gid text, choice text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  f jsonb;
  w jsonb;
  x jsonb;
begin
  select e, coalesce(g.manifest->'quickWith', '{}'::jsonb) into f, w from public.games g, jsonb_array_elements(coalesce(g.manifest->'settings', '[]'::jsonb)) e
   where g.id = gid and e->>'key' = g.manifest->>'quickBy' and e->>'kind' = 'choice';
  if f is null then return '{}'::jsonb; end if;
  if choice is null then return w || jsonb_build_object(f->>'key', f->'default'); end if;
  select o into x from jsonb_array_elements(f->'options') o where o#>>'{}' = choice;
  if x is null then raise exception 'invalid_settings' using errcode = 'P0001'; end if;
  return w || jsonb_build_object(f->>'key', x);
end;
$$;
revoke execute on function public._game_wish(text, text) from public, anon, authenticated;
