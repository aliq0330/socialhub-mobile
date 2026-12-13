import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { compareVersions, decideGate, gatePlatformOf, isFeatureDisabled, parseAppGate, parseVersion } from '../engine.ts';

const DEFAULT_RAW = {
  version: 1,
  maintenance: false,
  min_version: { ios: '0.0.0', android: '0.0.0', web: '0.0.0' },
  disabled_features: [],
  store_url: { ios: null, android: null },
};

describe('versions', () => {
  it('parses dotted versions and ignores a build suffix', () => {
    assert.deepEqual(parseVersion('1.2.3'), [1, 2, 3]);
    assert.deepEqual(parseVersion('v2.0'), [2, 0]);
    assert.deepEqual(parseVersion('1.4.0-beta.2'), [1, 4, 0]);
    assert.equal(parseVersion('beta'), null);
    assert.equal(parseVersion(''), null);
    assert.equal(parseVersion(3), null);
    assert.equal(parseVersion(null), null);
  });

  it('compares numerically, not as text', () => {
    assert.equal(compareVersions('1.9.0', '1.10.0'), -1);
    assert.equal(compareVersions('2.0.0', '1.99.99'), 1);
    assert.equal(compareVersions('1.2', '1.2.0'), 0);
    assert.equal(compareVersions('0.1.0', '0.1.0'), 0);
  });

  it('never says "older" for something it cannot read', () => {
    assert.equal(compareVersions('abc', '1.0.0'), 0);
    assert.equal(compareVersions('1.0.0', 'abc'), 0);
  });
});

describe('parseAppGate', () => {
  it('reads the default row the migration inserts', () => {
    const config = parseAppGate(DEFAULT_RAW);
    assert.deepEqual(config, {
      maintenance: false,
      minVersion: { ios: '0.0.0', android: '0.0.0', web: '0.0.0' },
      disabledFeatures: [],
      storeUrl: {},
    });
  });

  it('returns null for anything that is not an object (the app then runs normally)', () => {
    for (const raw of [null, undefined, 'x', 5, [], true]) assert.equal(parseAppGate(raw), null);
  });

  it('an empty object (the function when its row is missing) means no limits', () => {
    const config = parseAppGate({});
    assert.ok(config);
    assert.equal(decideGate(config, 'ios', '0.1.0').state, 'ok');
  });

  it('only a real boolean true turns maintenance on', () => {
    assert.equal(parseAppGate({ maintenance: true })?.maintenance, true);
    for (const odd of ['true', 1, 'yes', null, {}]) assert.equal(parseAppGate({ maintenance: odd })?.maintenance, false);
  });

  it('ignores unreadable minimum versions instead of blocking on them', () => {
    const config = parseAppGate({ min_version: { ios: 'soon', android: 7, web: '1.0.0' } });
    assert.deepEqual(config?.minVersion, { ios: '0.0.0', android: '0.0.0', web: '1.0.0' });
  });

  it('keeps only well-formed feature ids and https store links', () => {
    const config = parseAppGate({
      disabled_features: ['games', 'Voice Rooms', 42, 'world', '', 'a;b'],
      store_url: { ios: 'https://apps.apple.com/app/id1', android: 'http://insecure.example', web: 'javascript:alert(1)' },
    });
    assert.deepEqual(config?.disabledFeatures, ['games', 'world']);
    assert.deepEqual(config?.storeUrl, { ios: 'https://apps.apple.com/app/id1' });
  });
});

describe('decideGate', () => {
  const config = (extra: Record<string, unknown>) => parseAppGate({ ...DEFAULT_RAW, ...extra });

  it('lets everything through without a config', () => {
    assert.deepEqual(decideGate(null, 'android', '0.1.0'), { state: 'ok' });
  });

  it('blocks an old version and offers the store link of that platform', () => {
    const c = config({ min_version: { ios: '1.2.0', android: '2.0.0', web: '0.0.0' }, store_url: { ios: 'https://apps.apple.com/app/id1', android: null } });
    assert.deepEqual(decideGate(c, 'ios', '1.1.9'), { state: 'update_required', storeUrl: 'https://apps.apple.com/app/id1' });
    assert.deepEqual(decideGate(c, 'android', '1.9.9'), { state: 'update_required', storeUrl: null });
    assert.deepEqual(decideGate(c, 'ios', '1.2.0'), { state: 'ok' });
    assert.deepEqual(decideGate(c, 'web', '0.1.0'), { state: 'ok' });
  });

  it('maintenance wins over an old version', () => {
    const c = config({ maintenance: true, min_version: { ios: '9.0.0', android: '9.0.0', web: '9.0.0' } });
    assert.deepEqual(decideGate(c, 'ios', '0.1.0'), { state: 'maintenance' });
  });

  it('an unknown or unreadable app version never blocks', () => {
    const c = config({ min_version: { ios: '5.0.0', android: '5.0.0', web: '5.0.0' } });
    assert.deepEqual(decideGate(c, 'ios', null), { state: 'ok' });
    assert.deepEqual(decideGate(c, 'ios', undefined), { state: 'ok' });
    assert.deepEqual(decideGate(c, 'ios', 'dev'), { state: 'ok' });
  });
});

describe('kill switch and platform', () => {
  it('turns exactly the listed features off', () => {
    const c = parseAppGate({ disabled_features: ['games'] });
    assert.equal(isFeatureDisabled(c, 'games'), true);
    assert.equal(isFeatureDisabled(c, 'world'), false);
    assert.equal(isFeatureDisabled(null, 'games'), false);
  });

  it('maps platform names, unknown ones to web', () => {
    assert.equal(gatePlatformOf('ios'), 'ios');
    assert.equal(gatePlatformOf('android'), 'android');
    assert.equal(gatePlatformOf('web'), 'web');
    assert.equal(gatePlatformOf('windows'), 'web');
  });
});
