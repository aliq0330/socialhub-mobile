import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { reportError, resetErrorReporter, scrubText, setErrorSink, toReport, type ErrorReport } from '../errorReporter.ts';

let received: ErrorReport[] = [];
beforeEach(() => {
  resetErrorReporter();
  received = [];
  setErrorSink({ capture: (r) => received.push(r) });
});

describe('scrubText', () => {
  it('removes e-mail addresses, tokens and keys', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.abcDEF123_-xyz';
    const text = `failed for aliq@example.com with ${jwt} and Bearer abc.def-ghi and sb_publishable_zysbwF7z_A-1 and sb_secret_SHOULDNOTEXIST`;
    const clean = scrubText(text);
    assert.ok(!clean.includes('aliq@example.com'));
    assert.ok(!clean.includes('eyJhbGci'));
    assert.ok(!clean.includes('abc.def-ghi'));
    assert.ok(!clean.includes('zysbwF7z'));
    assert.ok(!clean.includes('SHOULDNOTEXIST'));
    assert.match(clean, /\[email\]/);
    assert.match(clean, /\[token\]/);
    assert.match(clean, /\[key\]/);
  });

  it('redacts secrets that sit in a URL query or fragment', () => {
    const clean = scrubText('GET https://x.supabase.co/rest?apikey=ABC123&select=id#access_token=XYZ&type=recovery');
    assert.ok(!clean.includes('ABC123') && !clean.includes('XYZ'));
    assert.match(clean, /select=id/);
    assert.match(clean, /type=recovery/);
  });

  it('leaves ordinary text alone', () => {
    assert.equal(scrubText('Cannot read property x of undefined at room 42'), 'Cannot read property x of undefined at room 42');
  });
});

describe('toReport', () => {
  it('reads Error objects, strings and odd values', () => {
    const fromError = toReport(new TypeError('boom'), { source: 'global', fatal: true });
    assert.equal(fromError.name, 'TypeError');
    assert.equal(fromError.message, 'boom');
    assert.equal(fromError.fatal, true);
    assert.equal(fromError.source, 'global');
    assert.ok(fromError.stack?.includes('boom'));
    assert.equal(toReport('plain text').message, 'plain text');
    assert.equal(toReport({ code: 7 }).message, '{"code":7}');
    assert.equal(toReport(undefined).message, 'undefined');
    assert.equal(toReport(null).message, 'null');
  });

  it('limits sizes and scrubs tags too', () => {
    const report = toReport(new Error('x'.repeat(5000)), { tags: { user: 'me@example.com', ['k'.repeat(100)]: 'v' } });
    assert.equal(report.message.length, 500);
    assert.equal(report.tags.user, '[email]');
    assert.ok(Object.keys(report.tags).every((k) => k.length <= 40));
  });

  it('handles values that cannot be turned into text', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    assert.doesNotThrow(() => toReport(circular));
  });
});

describe('reportError', () => {
  it('does nothing and never throws without a sink', () => {
    setErrorSink(null);
    assert.equal(reportError(new Error('a')), false);
  });

  it('hands a scrubbed report to the sink', () => {
    assert.equal(reportError(new Error('bad token Bearer abc123'), { source: 'service:chat' }, 1000), true);
    assert.equal(received.length, 1);
    assert.ok(!received[0]!.message.includes('abc123'));
    assert.equal(received[0]!.source, 'service:chat');
  });

  it('reports the same error once per window, then again after it', () => {
    assert.equal(reportError(new Error('same'), {}, 1000), true);
    assert.equal(reportError(new Error('same'), {}, 2000), false);
    assert.equal(reportError(new Error('same'), {}, 1000 + 31_000), true);
    assert.equal(received.length, 2);
  });

  it('stops after 20 different errors a minute, but a fatal one always gets through', () => {
    for (let i = 0; i < 25; i += 1) reportError(new Error(`e${i}`), {}, 5000 + i);
    assert.equal(received.length, 20);
    assert.equal(reportError(new Error('crash'), { fatal: true }, 5100), true);
    assert.equal(received.length, 21);
    assert.equal(reportError(new Error('later'), {}, 5000 + 61_000), true);
  });

  it('survives a sink that throws', () => {
    setErrorSink({
      capture: () => {
        throw new Error('sink down');
      },
    });
    assert.equal(reportError(new Error('a')), false);
  });
});
