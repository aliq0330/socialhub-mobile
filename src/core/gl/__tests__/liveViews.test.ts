import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { liveView, openLiveView } from '../liveViews.ts';

describe('how the 3D view in front runs', () => {
  it('knows now, the last minute, the worst second and the stops, and forgets when the view rests or closes', () => {
    let t = 1_000_000;
    const view = openLiveView('ludo', () => 'high', () => t);
    const run = (seconds: number, ms: number) => { for (let n = 0; n < (seconds * 1000) / ms; n += 1) { t += ms; view.frame(ms); } };
    assert.equal(liveView(t), null);
    run(20, 20);
    assert.deepEqual(liveView(t), { area: 'ludo', level: 'high', fps: 50, average: 50, lowest: 50, stops: 0 });
    run(5, 100);
    const slow = liveView(t)!;
    assert.ok(slow.fps <= 12 && slow.average > 30 && slow.lowest <= 11 && slow.stops === 50, JSON.stringify(slow));
    run(70, 20);
    assert.equal(liveView(t)!.stops, 0);
    view.frame(9000); // the app was away
    assert.equal(liveView(t)!.average, 50);
    assert.equal(liveView(t + 5000), null);
    assert.equal(liveView(t + 5000, true)?.fps, 50, 'a board between two moves');
    assert.equal(liveView(t + 61_000, true), null);
    view.close();
    assert.equal(liveView(t), null);
  });
  it('the view that drew last is the one in front', () => {
    let t = 2_000_000;
    const a = openLiveView('room', () => 'low', () => t);
    const b = openLiveView('chess', () => 'low', () => t);
    a.frame(16); t += 100; b.frame(16);
    assert.equal(liveView(t)?.area, 'chess');
    b.close();
    assert.equal(liveView(t)?.area, 'room');
    a.close();
  });
});
