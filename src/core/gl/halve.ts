import * as THREE from 'three';

/**
 * Large pictures in half size (a quarter of the memory) on a weak phone, or one whose memory ran short lately. The phone reads the picture
 * from its file itself, so it cannot be asked for a smaller one: it is loaded whole, copied smaller by the graphics chip and let go again, one
 * after the other, behind the loading screen. Only pictures a game has marked with `large` (surfaces and baked light): never cards, signs,
 * faces or anything with writing on it.
 */
export const large = (tex: THREE.Texture): THREE.Texture => {
  tex.userData.large = true;
  return tex;
};

/** What a renderer has already made smaller; a picture lives on in the next view, which loads it whole again. */
const smaller = new WeakMap<THREE.WebGLRenderer, WeakSet<object>>();

function marked(scene: THREE.Object3D): THREE.Texture[] {
  const out = new Set<THREE.Texture>();
  const look = (v: unknown) => { if (v instanceof THREE.Texture && v.userData.large === true) out.add(v); };
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    for (const x of Array.isArray(m) ? m : m ? [m] : []) {
      for (const v of Object.values(x)) look(v);
      const { uniforms } = x as THREE.ShaderMaterial;
      if (uniforms) for (const u of Object.values(uniforms)) look(u.value);
    }
  });
  return [...out];
}

/** Answers how many pictures became smaller. Best before the scene is drawn for the first time; what is small already is left alone. */
export const halveLarge = (renderer: THREE.WebGLRenderer, scene: THREE.Object3D): number => halvePictures(renderer, marked(scene));

/** The same for pictures one has at hand; the ones not marked with `large` stay as they are. */
export function halvePictures(renderer: THREE.WebGLRenderer, pictures: Iterable<THREE.Texture>): number {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  // Everything is bound through three.js's own book, so nothing has to be put back: `renderer.resetState()` reads `gl.canvas`, which a phone does not have.
  const { state } = renderer;
  const reach = renderer.extensions.get('EXT_texture_filter_anisotropic') as { TEXTURE_MAX_ANISOTROPY_EXT: number } | null;
  const had = smaller.get(renderer) ?? new WeakSet<object>();
  smaller.set(renderer, had);
  let done = 0;
  for (const tex of pictures) {
    if (tex.userData.large !== true) continue;
    const kept = renderer.properties.get(tex) as { __webglTexture?: WebGLTexture };
    if (kept.__webglTexture && had.has(kept.__webglTexture)) continue;
    const { width, height } = tex.image as { width: number; height: number };
    const [w, h] = [width >> 1, height >> 1];
    // Only what has an exact half.
    if (!(w >= 256 && h >= 256) || width % 2 || height % 2) continue;
    const copies = tex.generateMipmaps;
    renderer.initTexture(tex);
    const whole = kept.__webglTexture;
    const small = gl.createTexture();
    const from = gl.createFramebuffer();
    const to = gl.createFramebuffer();
    if (!whole || !small || !from || !to) continue;
    state.activeTexture(gl.TEXTURE0);
    state.bindTexture(gl.TEXTURE_2D, small);
    gl.texStorage2D(gl.TEXTURE_2D, copies ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, tex.colorSpace === THREE.SRGBColorSpace ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h);
    const wrap = (k: THREE.Wrapping) => (k === THREE.RepeatWrapping ? gl.REPEAT : k === THREE.MirroredRepeatWrapping ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap(tex.wrapS));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap(tex.wrapT));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, copies ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (reach && tex.anisotropy > 1) gl.texParameterf(gl.TEXTURE_2D, reach.TEXTURE_MAX_ANISOTROPY_EXT, 2);
    // Its first smaller copy is exactly the picture we want; without copies the chip mixes every four points into one.
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, whole, copies ? 1 : 0);
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small, 0);
    const good = gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE && gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    if (good) {
      gl.blitFramebuffer(0, 0, copies ? w : width, copies ? h : height, 0, 0, w, h, gl.COLOR_BUFFER_BIT, copies ? gl.NEAREST : gl.LINEAR);
      if (copies) gl.generateMipmap(gl.TEXTURE_2D);
    }
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.deleteFramebuffer(from);
    gl.deleteFramebuffer(to);
    state.unbindTexture();
    // three.js goes on with the smaller one and throws it away with the picture.
    if (good) { kept.__webglTexture = small; had.add(small); done += 1; }
    gl.deleteTexture(good ? whole : small);
  }
  if (done > 0) renderer.setRenderTarget(null);
  return done;
}
