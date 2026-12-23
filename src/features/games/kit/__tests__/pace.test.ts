import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { fitScale, LEAST_FIT, PICTURE_BUDGET_MS, tooEarly } from '../stage/pace.ts';

describe('pace of a 3D view', () => {
  const drawn = (hz: number, fps: number) => {
    let last = 0;
    let n = 0;
    for (let i = 1; i <= hz; i++) {
      const now = 1000 + (i * 1000) / hz;
      if (tooEarly(now, last, fps)) continue;
      last = now;
      n++;
    }
    return n;
  };
  it('draws 60 times a second on a 120 Hz screen and leaves a 60 Hz screen alone', () => {
    assert.equal(drawn(120, 60), 60);
    assert.equal(drawn(60, 60), 60);
    assert.equal(drawn(120, 30), 30);
    assert.equal(drawn(120, 0), 120);
  });
  it('lowers the sharpness only as far as a slow picture needs, and not without end', () => {
    assert.equal(fitScale(PICTURE_BUDGET_MS), 1);
    assert.equal(fitScale(Number.NaN), 1);
    assert.equal(fitScale(PICTURE_BUDGET_MS * 1.5), 0.8);
    assert.equal(fitScale(200), LEAST_FIT);
  });
});

describe('the two games that draw all the time', () => {
  for (const file of ['src/features/games/games/racing/components/RacingStage.tsx', 'src/features/games/games/nightfall/components/NightfallStage.tsx']) {
    const text = readFileSync(file, 'utf8');
    it(`${file.split('/').pop()} sets its own multisampling and rate`, () => {
      // Without `msaaSamples` expo-gl draws every picture with four samples on iOS, on the lowest setting too.
      assert.match(text, /<GLView[\s\S]*?msaaSamples=/);
      assert.match(text, /tooEarly\(/);
      assert.match(text, /bufferOf\(/);
    });
    it(`${file.split('/').pop()} never lets pictures pile up, and never builds or compiles while somebody plays`, () => {
      assert.match(text, /queue\.wait\(\)/);
      assert.match(text, /relief\.frame\(/);
      assert.match(text, /\.warm\(/);
      assert.match(text, /checkShaderErrors = __DEV__/);
      const loop = text.slice(text.indexOf('const frame = '));
      assert.ok(loop.length > 2000);
      // The old way down: a whole new scene in the middle of the game, seconds of standing still.
      assert.doesNotMatch(loop.slice(0, loop.indexOf('stop.current = ')), /setQuality\(|onQualityDrop\(/);
    });
  }
});

describe('their sounds', () => {
  it('tell the phone what a game needs: no position reports, and no switching the audio session off between two sounds', () => {
    for (const f of ['nightfall/client/audio.ts', 'nightfall/client/music.ts', 'racing/audio/useRacingSound.ts', 'subway/components/useRideSound.ts']) {
      const text = readFileSync(`src/features/games/games/${f}`, 'utf8');
      const made = text.match(/(create|use)AudioPlayer\((?!\))[^\n]*/g) ?? [];
      assert.ok(made.length > 0, f);
      for (const m of made) assert.match(m, /GAME_PLAYER/, `${f}: ${m}`);
    }
  });
});

describe('their displays', () => {
  it('never follow the whole frame: it is new ten times a second, and everything below would be redrawn with it', () => {
    const files = ['racing', 'nightfall'].flatMap((g) => readdirSync(`src/features/games/games/${g}`, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx')).map((f) => `src/features/games/games/${g}/${f}`));
    assert.ok(files.length > 20);
    const whole = files.filter((f) => /use(Racing|Nightfall)Hud\(\(\w+\) => \w+\.frame\)/.test(readFileSync(f, 'utf8')));
    assert.deepEqual(whole, []);
  });
});
