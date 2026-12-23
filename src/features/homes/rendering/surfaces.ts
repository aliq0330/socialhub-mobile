import * as THREE from 'three';

import type { HomeAssets } from './assets.ts';

/**
 * All surfaces of a home as the pages of two picture books (colour; bumps and roughness), so that one material can show any of them. Pages are drawn on the graphics
 * card from the loaded pictures, one in each frame. The books grow when more surfaces are used at once; a surface nobody uses any more gives its page to the next.
 */
export interface SurfaceBook {
  color: () => THREE.Texture;
  detail: () => THREE.Texture;
  /** Page of a surface, or -1 while it is not there yet. */
  page(name: string): number;
  /** The surfaces one user of the book (the building, the furniture) shows now, in place of the ones it named before. */
  want(who: string, names: Iterable<string>): void;
  /** Draws one waiting page; true when something changed. */
  step(renderer: THREE.WebGLRenderer): boolean;
  idle(): boolean;
  dispose(): void;
}

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const STEPS = [12, 20, 28, 44, 64, 84];
/** Large pages only for a thin book: a phone has a few hundred megabytes for everything. */
const LARGE_PAGES = 28;

export function createSurfaceBook(assets: HomeAssets, colorSize: number, detailSize: number, anisotropy: number, onChange: () => void): SurfaceBook {
  const book = (size: number, pages: number) => {
    const t = new THREE.WebGLArrayRenderTarget(size, size, pages);
    t.depthBuffer = false;
    const x = t.texture;
    x.format = THREE.RGBAFormat;
    x.type = THREE.UnsignedByteType;
    x.generateMipmaps = false; // three.js would make them for a flat picture; `mip` does it for the book
    x.minFilter = THREE.LinearMipmapLinearFilter;
    x.magFilter = THREE.LinearFilter;
    x.wrapS = x.wrapT = THREE.RepeatWrapping;
    x.anisotropy = anisotropy;
    return t;
  };
  let pages = 0;
  let color = book(4, 1);
  let detail = book(4, 1);
  /** Without bumps (`detailSize` 0) their pictures are neither loaded nor kept. */
  const bumps = detailSize > 0;
  let alive = true;
  let loading = 0;
  const at = new Map<string, number>();
  const wanted: string[] = [];
  const asked = new Set<string>();
  const users = new Map<string, ReadonlySet<string>>();
  const used = (n: string) => [...users.values()].some((u) => u.has(n));
  const ready: { name: string; color: THREE.Texture; detail: THREE.Texture | null }[] = [];
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ uniforms: { t: { value: null }, uPlain: { value: 0 } }, vertexShader: VERT, fragmentShader: 'uniform sampler2D t; uniform float uPlain; varying vec2 vUv; void main() { gl_FragColor = uPlain > 0.5 ? vec4(0.5, 0.5, 0.7, 1.0) : vec4(texture2D(t, vUv).rgb, 1.0); }', depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false }),
  );
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.Camera();

  const load = () => {
    while (loading < 4 && wanted.length) {
      const name = wanted.shift()!;
      loading++;
      Promise.all([assets.picture('homes', `surfaces/${name}_c.jpg`, true, true), !bumps ? null : assets.picture('homes', `surfaces/${name}_n.jpg`, true, true).catch(() => null)])
        .then(([c, d]) => {
          if (!c || !alive) {
            c?.dispose();
            d?.dispose();
          } else ready.push({ name, color: c, detail: d });
        })
        .catch(() => undefined) // a surface that cannot be read stays a plain colour
        .finally(() => {
          loading--;
          if (alive) {
            load();
            onChange();
          }
        });
    }
  };
  const draw = (r: THREE.WebGLRenderer, t: THREE.Texture | null, to: THREE.WebGLArrayRenderTarget, page: number) => {
    const u = (quad.material as THREE.ShaderMaterial).uniforms;
    u.t!.value = t;
    u.uPlain!.value = t ? 0 : 1;
    r.setRenderTarget(to, page);
    r.render(scene, cam);
  };
  const mip = (r: THREE.WebGLRenderer, t: THREE.WebGLArrayRenderTarget) => {
    const gl = r.getContext() as WebGL2RenderingContext;
    const tex = (r.properties.get(t.texture) as { __webglTexture: WebGLTexture }).__webglTexture;
    r.state.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  };
  const ask = (n: string) => {
    if (asked.has(n)) return;
    asked.add(n);
    wanted.push(n);
  };

  return {
    color: () => color.texture,
    detail: () => detail.texture,
    page: (n) => at.get(n) ?? -1,
    want(who, names) {
      users.set(who, new Set(names));
      const now = new Set([...users.values()].flatMap((u) => [...u]));
      if (now.size > pages) {
        // a thicker book: what is still in use is loaded again
        pages = STEPS.find((n) => n >= now.size) ?? now.size;
        color.dispose();
        if (bumps) detail.dispose();
        color = book(pages > LARGE_PAGES ? Math.min(512, colorSize) : colorSize, pages);
        if (bumps) detail = book(detailSize, pages);
        for (const n of at.keys()) asked.delete(n);
        at.clear();
        onChange();
      }
      for (const n of now) ask(n);
      load();
    },
    step(r) {
      const next = ready.shift();
      if (!next) return false;
      if (!used(next.name)) {
        next.color.dispose();
        next.detail?.dispose();
        asked.delete(next.name);
        return false;
      }
      let page = at.get(next.name) ?? -1;
      if (page < 0) {
        const taken = new Set(at.values());
        page = 0;
        while (page < pages && taken.has(page)) page++;
        if (page === pages) {
          const old = [...at].find(([n]) => !used(n))!;
          at.delete(old[0]);
          asked.delete(old[0]);
          page = old[1];
        }
      }
      const was = r.getRenderTarget();
      const auto = r.autoClear;
      r.autoClear = false;
      draw(r, next.color, color, page);
      mip(r, color);
      if (bumps) {
        draw(r, next.detail, detail, page);
        mip(r, detail);
      }
      r.setRenderTarget(was);
      r.autoClear = auto;
      next.color.dispose();
      next.detail?.dispose();
      at.set(next.name, page);
      return true;
    },
    idle: () => !loading && !wanted.length && !ready.length,
    dispose() {
      alive = false;
      color.dispose();
      detail.dispose();
      for (const x of ready) {
        x.color.dispose();
        x.detail?.dispose();
      }
      quad.geometry.dispose();
      (quad.material as THREE.Material).dispose();
    },
  };
}
