import * as THREE from 'three';

/** How a piece shines. `glow`: 0 nothing, 1 and 2 take the two glowing colours of the whole (a burning head, burning boots), 3 = lit by nothing at all. */
export interface Finish { rough: number; metal?: number; shine?: number; glow?: 0 | 1 | 2 | 3; color?: THREE.Color; both?: boolean }

/**
 * A figure of stiff pieces that move against each other, in one drawing: every piece keeps its own place (an empty thing in the scene that is moved as before),
 * its corners know which piece they belong to, and the graphics chip puts them together. Twenty drawings become one.
 */
export function rigidFigure() {
  const pieces: { g: THREE.BufferGeometry; f: Finish; node: THREE.Object3D; from: number }[] = [];
  const hot = [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] as const;
  let count = 0;
  return {
    hot,
    /** Adds a piece; answers the thing to move. Piece after piece with the same geometry share nothing but the work of making it. */
    add(g: THREE.BufferGeometry, f: Finish, to: THREE.Object3D): THREE.Object3D & { from: number } {
      const node = Object.assign(new THREE.Object3D(), { from: count });
      to.add(node);
      pieces.push({ g, f, node, from: count });
      count += g.attributes.position!.count;
      return node;
    },
    /** All pieces as one mesh; it stands in the scene itself, not in the figure. Call it when every piece stands in its first place under `root`. */
    build(root: THREE.Object3D): THREE.Mesh {
      root.updateMatrixWorld(true);
      const [place, normal, color] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 3)];
      const look = new Float32Array(count * 4);
      const part = new Float32Array(count);
      const index: number[] = [];
      const white = new THREE.Color(1, 1, 1);
      pieces.forEach(({ g, f, node, from }, k) => {
        const [p, n, c] = [g.attributes.position!, g.attributes.normal!, g.attributes.color];
        const own = f.color ?? white;
        for (let i = 0; i < p.count; i += 1) {
          const at = from + i;
          place.set([p.getX(i), p.getY(i), p.getZ(i)], at * 3);
          normal.set([n.getX(i), n.getY(i), n.getZ(i)], at * 3);
          color.set([own.r * (c?.getX(i) ?? 1), own.g * (c?.getY(i) ?? 1), own.b * (c?.getZ(i) ?? 1)], at * 3);
          look.set([f.rough, f.metal ?? 0, f.shine ?? 0.5, f.glow ?? 0], at * 4);
          part[at] = k;
        }
        const order = g.index ? [...g.index.array] : Array.from({ length: p.count }, (_, i) => i);
        // in a mirror the corners run the other way round
        const turned = node.matrixWorld.determinant() < 0;
        for (let i = 0; i < order.length; i += 3) {
          const [a, b, c2] = [order[i]! + from, order[i + 1]! + from, order[i + 2]! + from];
          if (!turned || f.both) index.push(a, b, c2);
          if (turned || f.both) index.push(a, c2, b);
        }
      });
      const all = new THREE.BufferGeometry();
      all.setAttribute('position', new THREE.BufferAttribute(place, 3));
      all.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
      all.setAttribute('color', new THREE.BufferAttribute(color, 3));
      all.setAttribute('aLook', new THREE.BufferAttribute(look, 4));
      all.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
      all.setIndex(index);
      const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, envMapIntensity: 1 });
      const own = { uPart: { value: pieces.map((q) => q.node.matrixWorld) }, uHot: { value: hot } };
      // The simple materials of old phones (`plain.ts`) keep this: what they do not have is simply not found.
      material.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, own);
        s.vertexShader = s.vertexShader
          .replace('#include <common>', /* i18n-ignore: shader code */ `#include <common>\nattribute vec4 aLook; attribute float aPart; uniform mat4 uPart[${pieces.length}]; varying vec4 vLook;`)
          .replace('#include <beginnormal_vertex>', 'mat4 own = uPart[int(aPart + 0.5)]; vLook = aLook;\nvec3 objectNormal = mat3(own) * normal;')
          .replace('#include <begin_vertex>', 'vec3 transformed = (own * vec4(position, 1.0)).xyz;');
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 uHot[2]; varying vec4 vLook;')
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vLook.x;')
          .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vLook.y;')
          .replace('#include <emissivemap_fragment>', 'if (vLook.w > 0.5 && vLook.w < 2.5) totalEmissiveRadiance += vLook.w < 1.5 ? uHot[0] : uHot[1];')
          .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined(USE_ENVMAP) && defined(STANDARD)\nradiance *= vLook.z; iblIrradiance *= vLook.z;\n#endif')
          .replace('#include <opaque_fragment>', 'if (vLook.w > 2.5) outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>');
      };
      material.customProgramCacheKey = () => `rigid-${pieces.length}`;
      const mesh = new THREE.Mesh(all, material);
      mesh.name = 'rigid';
      mesh.frustumCulled = false;
      return mesh;
    },
  };
}
