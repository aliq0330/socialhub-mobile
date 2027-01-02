import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const names = (text: string): string[] => [...text.matchAll(/'(\w+)'/g)].map((m) => m[1]!);

test('faces of a room: the database gives every part the round picture is drawn from, and nothing else', () => {
  const parts = names(readFileSync('src/features/avatar/creator3d/services/faceService.ts', 'utf8').match(/const PARTS = \[([^\]]*)\]/)![1]!);
  const last = readdirSync('supabase/migrations').sort().map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8')).filter((sql) => sql.includes('function public.game_room_faces(')).pop()!;
  const given = names(last.slice(last.indexOf('function public.game_room_faces(')).match(/array\[([^\]]*)\]/)![1]!);
  assert.deepEqual(given, parts);
});
