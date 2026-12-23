import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { WebGL2UnsupportedError, glVersionString, hasWebGL2, isWebGL2Unsupported, needsContextCheckWorkaround, sendOnlyTheChange } from '../webgl2.ts';

class WebGLRenderingContext {}
class WebGL2RenderingContext {}
const globals = { WebGLRenderingContext, WebGL2RenderingContext };

describe('WebGL 2 check before three.js', () => {
  it('refuses what three.js r163+ refuses: an expo-gl ES 2 context or a WebGL 1 context object', () => {
    // The owner's Android phone (2026-12-13): expo-gl fell back to OpenGL ES 2.
    assert.equal(hasWebGL2(Object.assign(new WebGLRenderingContext(), { supportsWebGL2: false }), globals), false);
    assert.equal(hasWebGL2(new WebGLRenderingContext(), globals), false);
    assert.equal(hasWebGL2({ supportsWebGL2: false }, globals), false);
  });

  it('accepts a WebGL 2 context and anything three.js would not refuse', () => {
    assert.equal(hasWebGL2(Object.assign(new WebGL2RenderingContext(), { supportsWebGL2: true }), globals), true);
    assert.equal(hasWebGL2({ supportsWebGL2: true }, globals), true);
    assert.equal(hasWebGL2({}, {}), true);
    assert.equal(hasWebGL2({}, { WebGLRenderingContext: 'not a class' }), true);
  });

  it('spots a real WebGL 2 context that three.js would mistake for WebGL 1 (old expo-gl prototype chain)', () => {
    // Expo Go on the owner's Xiaomi Pad 8 (Android 16), 2026-12-13: WebGL2RenderingContext inherited from WebGLRenderingContext.
    class LegacyWebGL2 extends WebGLRenderingContext {}
    const legacy = { WebGLRenderingContext, WebGL2RenderingContext: LegacyWebGL2 };
    const tabletGl = Object.assign(new LegacyWebGL2(), { supportsWebGL2: true });
    assert.equal(hasWebGL2(tabletGl, legacy), true);
    assert.equal(needsContextCheckWorkaround(tabletGl, legacy), true);
    // Never for a real WebGL 1 context, and not needed for a clean WebGL 2 one.
    assert.equal(needsContextCheckWorkaround(Object.assign(new WebGLRenderingContext(), { supportsWebGL2: false }), legacy), false);
    assert.equal(needsContextCheckWorkaround(Object.assign(new WebGL2RenderingContext(), { supportsWebGL2: true }), globals), false);
    // expo-gl says ES 3 even if the class chain is odd.
    assert.equal(hasWebGL2(Object.assign(new WebGLRenderingContext(), { supportsWebGL2: true }), globals), true);
  });

  it('reads the driver version safely', () => {
    assert.equal(glVersionString({ VERSION: 7938, getParameter: (n) => (n === 7938 ? 'OpenGL ES 2.0 V@415.0' : null) }), 'OpenGL ES 2.0 V@415.0');
    assert.equal(glVersionString({}), '');
    assert.equal(
      glVersionString({
        VERSION: 1,
        getParameter: () => {
          throw new Error('lost');
        },
      }),
      '',
    );
  });

  it('recognises the unsupported error, ours and the one three.js throws', () => {
    assert.equal(isWebGL2Unsupported(new WebGL2UnsupportedError('x')), true);
    assert.equal(isWebGL2Unsupported(new Error('THREE.WebGLRenderer: WebGL 1 is not supported since r163.')), true);
    assert.equal(isWebGL2Unsupported(new Error('other')), false);
    assert.equal(isWebGL2Unsupported('WebGL 1 is not supported'), false);
  });
});

describe('sending only a part of an array (expo-gl leaves out where the part begins and how long it is)', () => {
  const phone = () => {
    const got: [number, number[] | null][] = [];
    // As expo-gl does it: everything that is handed over, at the given place.
    const gl = { bufferSubData: (_t: number, at: number, data: Float32Array | null) => { got.push([at, data && [...data]]); } };
    return { gl: gl as { bufferSubData(t: number, at: number, d: Float32Array | null, from?: number, n?: number): void }, got };
  };
  it('hands over just the part three.js asked for', () => {
    const { gl, got } = phone();
    sendOnlyTheChange(gl);
    sendOnlyTheChange(gl);
    const all = Float32Array.from([1, 2, 3, 4, 5]);
    gl.bufferSubData(0, 8, all, 2, 2);
    gl.bufferSubData(0, 12, all, 3);
    gl.bufferSubData(0, 0, all);
    gl.bufferSubData(0, 0, null);
    assert.deepEqual(got, [[8, [3, 4]], [12, [4, 5]], [0, [1, 2, 3, 4, 5]], [0, null]]);
  });
  it('leaves alone what it cannot change', () => {
    assert.doesNotThrow(() => { sendOnlyTheChange({}); sendOnlyTheChange(Object.freeze({ bufferSubData() {} })); });
  });
});
