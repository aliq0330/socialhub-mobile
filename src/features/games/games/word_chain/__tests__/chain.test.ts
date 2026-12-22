import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ROW_HEIGHT, chainRows, letterX, linkPath, upperWord } from '../chain.ts';
import { nextLetter } from '../rules.ts';

describe('word chain on the board', () => {
  it('writes capitals by the language of the room', () => {
    assert.equal(upperWord('tr', 'kiraz ışığı'), 'KİRAZ IŞIĞI');
    assert.equal(upperWord('en', 'pixie'), 'PIXIE');
  });

  it('keeps every word inside the board, also the longest on the narrowest phone', () => {
    const words = ['at', 'televizyon', 'n'.repeat(24), 'nar'];
    for (const width of [300, 354, 580]) {
      for (const r of chainRows('tr', words, width, 22, 0)) {
        assert.ok(r.x >= 21.9 && r.x + r.cell * r.letters.length <= width - 21.9, `${r.word} ${width}`);
        assert.ok(r.cell > 10);
      }
    }
  });

  it('swaps sides by the place in the game, so a word stays put when older ones leave the board', () => {
    const a = chainRows('tr', ['kalem', 'masa', 'araba'], 354, 22, 0, 0);
    const b = chainRows('tr', ['masa', 'araba'], 354, 22, 0, 1);
    assert.equal(a[0]!.x, 22);
    assert.ok(a[1]!.x > 22);
    assert.equal(b[0]!.x, a[1]!.x);
    assert.equal(b[1]!.x, a[2]!.x);
    assert.equal(a[2]!.y - a[1]!.y, ROW_HEIGHT);
  });

  it('rings the letter the server asks for next (the one before a closing ğ)', () => {
    for (const w of ['kalem', 'dağ', 'yağ', 'ordu']) {
      const r = chainRows('tr', [w], 354, 22, 0)[0]!;
      assert.equal([...w][r.link], nextLetter('tr', w));
    }
    assert.equal(chainRows('en', ['pig'], 354, 22, 0)[0]!.link, 2);
  });

  it('ties the ring to the first letter of the next word', () => {
    const [a, b] = chainRows('tr', ['kalem', 'masa'], 354, 22, 0) as [ReturnType<typeof chainRows>[number], ReturnType<typeof chainRows>[number]];
    const d = linkPath(a, b);
    assert.ok(d.startsWith(`M${letterX(a, 4)} `));
    assert.ok(d.includes(` ${letterX(b, 0)} `));
  });
});
