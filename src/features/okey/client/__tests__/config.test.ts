import assert from 'node:assert/strict';
import test from 'node:test';

import { DEFAULT_SERVER_URL, isServerUrl, okeyServerUrl, savedServerUrl, setSavedServerUrl } from '../config.ts';

test('server address: only ws:// and wss:// addresses with a host are accepted', () => {
  assert.equal(isServerUrl('wss://okey-server-ab12.onrender.com/ws'), true);
  assert.equal(isServerUrl(' ws://192.168.1.20:8080 '), true);
  assert.equal(isServerUrl('https://example.com/ws'), false);
  assert.equal(isServerUrl('wss://'), false);
  assert.equal(isServerUrl('wss://exa mple.com'), false);
  assert.equal(isServerUrl(''), false);
});

test('server address: the saved address beats the build setting, which beats the default; a bad saved value is dropped', () => {
  setSavedServerUrl(null);
  delete process.env.EXPO_PUBLIC_OKEY_SERVER_URL;
  assert.equal(okeyServerUrl(), DEFAULT_SERVER_URL);
  process.env.EXPO_PUBLIC_OKEY_SERVER_URL = 'wss://from-build.example/ws';
  assert.equal(okeyServerUrl(), 'wss://from-build.example/ws');
  setSavedServerUrl(' wss://saved.example/ws ');
  assert.equal(okeyServerUrl(), 'wss://saved.example/ws');
  setSavedServerUrl('http://nope');
  assert.equal(savedServerUrl(), null);
  assert.equal(okeyServerUrl(), 'wss://from-build.example/ws');
  process.env.EXPO_PUBLIC_OKEY_SERVER_URL = 'not a url';
  assert.equal(okeyServerUrl(), DEFAULT_SERVER_URL, 'a malformed build value is ignored');
  delete process.env.EXPO_PUBLIC_OKEY_SERVER_URL;
});
