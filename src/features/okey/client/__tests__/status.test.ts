import assert from 'node:assert/strict';
import { test } from 'node:test';

import { statusUrl, waitingTables } from '../status.ts';

test('the status address is the server address over http, without the socket path', () => {
  assert.equal(statusUrl('wss://okey.example/ws'), 'https://okey.example/status');
  assert.equal(statusUrl('ws://192.168.1.4:8080/ws/'), 'http://192.168.1.4:8080/status');
  assert.equal(statusUrl('wss://okey.example'), 'https://okey.example/status');
});

test('only an Okey status with a table count is read', () => {
  assert.equal(waitingTables({ name: 'okey', lobby: 3 }), 3);
  assert.equal(waitingTables({ name: 'okey' }), null);
  assert.equal(waitingTables({ name: 'other', lobby: 3 }), null);
  assert.equal(waitingTables('ok'), null);
  assert.equal(waitingTables({ name: 'okey', lobby: -1 }), null);
});
