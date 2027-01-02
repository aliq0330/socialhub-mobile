import assert from 'node:assert/strict';
import { test } from 'node:test';

import { closedByItself, parseLastRun, warnedOn, type LastRun } from '../lastRun.ts';

const run: LastRun = { startedAt: 1_000, at: 121_000, front: true, page: '/games/solo/[gameId]', place: 'okey', view: 'okey', level: 'high', fps: 60, warnings: 2, firstWarning: 90, heap: 120, outside: 30 };

test('a run that ended in front is reported with where it was, how long it ran and the memory warnings', () => {
  assert.deepEqual(closedByItself(parseLastRun(JSON.stringify(run)), 131_000), {
    tags: { page: '/games/solo/[gameId]', place: 'okey', view: 'okey', level: 'high', fps: '60', firstWarning: '90', heap: '120', outside: '30', warnings: '2', ran: '120', quiet: '10' },
  });
});

test('a run that was sent away first ended as it should; on a plain page nothing is said about 3D', () => {
  assert.equal(closedByItself({ ...run, front: false }, 131_000), null);
  assert.equal(closedByItself(null, 131_000), null);
  assert.deepEqual(closedByItself({ ...run, place: null, view: null, level: null, fps: null, warnings: 0, firstWarning: null, heap: null, outside: null }, 121_000)?.tags, { page: '/games/solo/[gameId]', warnings: '0', ran: '120', quiet: '0' });
});

test('the pages on which the phone warned go along, the last one first, short enough for a tag', () => {
  assert.equal(warnedOn([]), null);
  const warned = warnedOn(['/games/solo/[gameId]', '/games/shop/[gameId]', '/games/shop/[gameId]']);
  assert.equal(warned, '/games/shop/[gameId] 2, /games/solo/[gameId] 1');
  assert.equal(closedByItself(parseLastRun(JSON.stringify({ ...run, warned })), 131_000)?.tags.warned, warned);
  assert.ok(warnedOn(Array.from({ length: 40 }, (_, i) => `/page/${i}`))!.length <= 80);
});

test('what cannot be read is no report', () => {
  for (const raw of [null, '', 'x', 'null', '[]', '{"front":true}', '{"startedAt":"1","at":2,"front":true}']) assert.equal(parseLastRun(raw), null);
});
