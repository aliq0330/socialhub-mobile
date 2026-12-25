import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AnimationController } from '../animation.ts';
import { EMOTES, EmoteGate, RateLimiter, RemoteEmoteLimiter, getEmote } from '../../../../shared/venue/emotes.ts';

describe('emotes', () => {
  it('provides every required social interaction', () => {
    for (const id of ['wave', 'clap', 'dance', 'salute', 'laugh', 'cry', 'handOnHip', 'heart', 'confetti']) assert.ok(getEmote(id), id);
    assert.equal(new Set(EMOTES.map((e) => e.id)).size, EMOTES.length);
  });

  it('gate enforces per-emote cooldown and a global burst limit', () => {
    const g = new EmoteGate();
    assert.equal(g.check('nope', 0), 'unknown');
    assert.equal(g.check('wave', 0), 'ok');
    assert.equal(g.check('wave', 500), 'cooldown');
    assert.equal(g.check('clap', 600), 'ok');
    assert.equal(g.check('laugh', 700), 'ok');
    assert.equal(g.check('cry', 800), 'rate_limited');
    assert.equal(g.check('cry', 3000), 'ok', 'tokens refill');
  });

  it('receiver-side limiter stops a flooding client but keeps others unaffected', () => {
    const l = new RemoteEmoteLimiter();
    let allowed = 0;
    for (let i = 0; i < 100; i += 1) if (l.allow('spammer', i * 10)) allowed += 1;
    assert.ok(allowed <= 5, `allowed ${allowed}`);
    assert.equal(l.allow('other', 0), true);
  });

  it('token bucket refills over time', () => {
    const b = new RateLimiter(2, 1);
    assert.deepEqual([b.take(0), b.take(0), b.take(0)], [true, true, false]);
    assert.equal(b.take(1100), true);
  });
});

describe('animation controller', () => {
  it('follows movement when no emote is playing', () => {
    const a = new AnimationController();
    assert.deepEqual(['idle', 'walk', 'run', 'sit'].map((m) => a.resolve(m as never, 0)), ['idle', 'walk', 'run', 'sit']);
  });

  it('plays an emote for its duration, then returns to the movement animation', () => {
    const a = new AnimationController();
    assert.equal(a.play('wave', 0), 'wave');
    assert.equal(a.resolve('idle', 1000), 'wave');
    assert.equal(a.resolve('idle', 2700), 'idle');
    assert.equal(a.currentEmote, null);
  });

  it('moving cancels an emote; unknown emotes do nothing', () => {
    const a = new AnimationController();
    a.play('dance', 0);
    assert.equal(a.resolve('walk', 100), 'walk');
    assert.equal(a.play('moonwalk', 0), null);
    assert.equal(a.resolve('idle', 0), 'idle');
  });

  it('sitting stops a dance but a seated player may still wave', () => {
    const a = new AnimationController();
    a.play('dance', 0);
    assert.equal(a.resolve('sit', 10), 'sit');
    a.play('wave', 20);
    assert.equal(a.resolve('sit', 30), 'wave');
  });
});
