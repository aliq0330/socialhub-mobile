import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { WebGL2UnsupportedError, glVersionString, hasWebGL2, isWebGL2Unsupported, needsContextCheckWorkaround } from '../webgl2.ts';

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
