import * as THREE from 'three';

import { CAPE_COLS, CAPE_POINTS, CAPE_ROWS, capeNormals, createCapeCloth, createHeadwind, smoothCape } from '../engine/cape';

import { asInTheWorld } from '@/core/gl/quickPose';

/**
 * Moves the cape of a costume. The mesh knows where each vertex lies on the cape (`_SURFACE` z across, w from the collar to the hem, 0 on
 * everything that is no cape); the cloth itself is a net of 63 points (`engine/cape.ts`). The skin of the mesh says where the net would
 * hang, the difference to where the cloth is goes to the vertex shader, which spreads it smoothly between the points.
 *
 * STATUS: rendered in a desktop browser (headless Chromium, software WebGL); never run on a phone (Expo Go / expo-gl).
 */
export interface CapeUniforms {
  uCape: { value: Float32Array };
  uCapeTurn: { value: Float32Array };
}

export const newCapeUniforms = (): CapeUniforms => ({ uCape: { value: new Float32Array(CAPE_POINTS * 3) }, uCapeTurn: { value: new Float32Array(CAPE_POINTS * 3) } });

/** Smooth between the points (quadratic B-spline: nine of them), without a crease at the net's lines. */
export const CAPE_VERTEX = /* glsl */ `
uniform vec3 uCape[ ${CAPE_POINTS} ];
uniform vec3 uCapeTurn[ ${CAPE_POINTS} ];
void capeAt( vec2 place, out vec3 move, out vec3 turn ) {
	vec2 g = place * vec2( ${(CAPE_COLS - 1).toFixed(1)}, ${(CAPE_ROWS - 1).toFixed(1)} );
	vec2 mid = floor( g + 0.5 );
	vec2 f = g - mid;
	vec3 wx = vec3( 0.5 * ( 0.5 - f.x ) * ( 0.5 - f.x ), 0.75 - f.x * f.x, 0.5 * ( 0.5 + f.x ) * ( 0.5 + f.x ) );
	vec3 wy = vec3( 0.5 * ( 0.5 - f.y ) * ( 0.5 - f.y ), 0.75 - f.y * f.y, 0.5 * ( 0.5 + f.y ) * ( 0.5 + f.y ) );
	move = vec3( 0.0 );
	turn = vec3( 0.0 );
	for ( int r = 0; r < 3; r ++ ) {
		for ( int c = 0; c < 3; c ++ ) {
			int i = int( clamp( mid.y + float( r ) - 1.0, 0.0, ${(CAPE_ROWS - 1).toFixed(1)} ) ) * ${CAPE_COLS} + int( clamp( mid.x + float( c ) - 1.0, 0.0, ${(CAPE_COLS - 1).toFixed(1)} ) );
			float w = wx[ c ] * wy[ r ];
			move += uCape[ i ] * w;
			turn += uCapeTurn[ i ] * w;
		}
	}
}
`;

export const CAPE_NORMAL = /* glsl */ `
	vec3 capeMove = vec3( 0.0 );
	if ( _surface.w > 0.0 ) {
		vec3 capeTurn;
		capeAt( _surface.zw, capeMove, capeTurn );
		float capeCos = sqrt( max( 1.0 - dot( capeTurn, capeTurn ), 0.0 ) );
		vec3 sewnNormal = objectNormal;
		objectNormal = objectNormal * capeCos + cross( capeTurn, objectNormal ) + capeTurn * dot( capeTurn, objectNormal ) / ( 1.0 + capeCos );
		// the cloth and its lining lie 4 mm apart: that turns with the cloth too
		capeMove += 0.002 * ( objectNormal - sewnNormal );
	}
`;

export interface CapeMotion {
  /** After the animation of the frame. */
  update(dt: number, time: number): void;
}

const LIMBS: readonly (readonly [string, string, number])[] = [
  ['Leg', 'Foot', 0.085],
  ['Foot', 'ToeBase', 0.075],
  ['UpLeg', 'Leg', 0.1],
  ['Shoulder', 'Arm', 0.1],
  ['Arm', 'ForeArm', 0.115],
  ['ForeArm', 'Hand', 0.095],
];

const v = new THREE.Vector3();
const inverse = new THREE.Matrix4();
const turnBack = new THREE.Matrix3();

/** Null when the garment has no cape. */
export function createCapeMotion(mesh: THREE.SkinnedMesh, root: THREE.Object3D, uniforms: CapeUniforms): CapeMotion | null {
  const surface = mesh.geometry.getAttribute('_surface');
  const position = mesh.geometry.getAttribute('position');
  if (!surface) return null;
  // the vertex of the cape nearest to every point of the net
  const vertex = new Int32Array(CAPE_POINTS).fill(-1);
  const best = new Float32Array(CAPE_POINTS).fill(1);
  for (let i = 0; i < surface.count; i += 1) {
    const w = surface.getW(i);
    if (w <= 0) continue;
    const c = surface.getZ(i) * (CAPE_COLS - 1);
    const r = w * (CAPE_ROWS - 1);
    const k = Math.round(r) * CAPE_COLS + Math.round(c);
    const d = Math.hypot(c - Math.round(c), r - Math.round(r));
    if (d < best[k]!) {
      best[k] = d;
      vertex[k] = i;
    }
  }
  if (vertex.some((i) => i < 0)) return null;
  const bone = (end: string) => mesh.skeleton.bones.find((b) => b.name.endsWith(end)) ?? null;
  const hips = bone('Hips');
  const feet = [bone('LeftFoot'), bone('RightFoot')].filter((b): b is THREE.Bone => b !== null);
  const [left, right] = [bone('LeftUpLeg'), bone('RightUpLeg')];
  if (!hips || !left || !right || feet.length < 2) return null;

  // what the cape slides over: from joint to joint, with the clothes round it (metres on the model)
  const limbs: { a: THREE.Bone; b: THREE.Bone; r: number }[] = [];
  for (const side of ['Left', 'Right']) {
    for (const [from, to, r] of LIMBS) {
      const [a, b] = [bone(side + from), bone(side + to)];
      if (a && b) limbs.push({ a, b, r });
    }
  }

  root.updateWorldMatrix(true, true);
  const scale = mesh.getWorldScale(v).x;
  const sewn = new Float32Array(CAPE_POINTS * 3);
  vertex.forEach((i, k) => v.fromBufferAttribute(position, i).multiplyScalar(scale).toArray(sewn, k * 3));
  const cloth = createCapeCloth(sewn);
  const headwind = createHeadwind();
  const target = new Float32Array(CAPE_POINTS * 3);
  const offset = new Float32Array(CAPE_POINTS * 3);
  const drawn = new Float32Array(CAPE_POINTS * 3);
  const n0 = new Float32Array(CAPE_POINTS * 3);
  const n1 = new Float32Array(CAPE_POINTS * 3);
  const capsules = new Float32Array(limbs.length * 7);
  const spots = feet.map(() => new THREE.Vector3());
  const across = new THREE.Vector3();
  const move = uniforms.uCape.value;
  const turn = uniforms.uCapeTurn.value;

  return {
    update(dt, time) {
      root.updateWorldMatrix(true, true);
      asInTheWorld(mesh);
      vertex.forEach((i, k) => {
        v.fromBufferAttribute(position, i);
        mesh.applyBoneTransform(i, v);
        v.applyMatrix4(mesh.matrixWorld).toArray(target, k * 3);
      });
      feet.forEach((f, i) => f.getWorldPosition(spots[i]!));
      limbs.forEach((l, i) => {
        v.setFromMatrixPosition(l.a.matrixWorld).toArray(capsules, i * 7);
        v.setFromMatrixPosition(l.b.matrixWorld).toArray(capsules, i * 7 + 3);
        capsules[i * 7 + 6] = l.r * scale;
      });
      // the way the hips look: across the thighs, turned a quarter
      across.setFromMatrixPosition(left.matrixWorld).sub(v.setFromMatrixPosition(right.matrixWorld)).setY(0);
      if (across.lengthSq() < 1e-8) across.set(1, 0, 0);
      across.normalize();
      const floor = root.matrixWorld.elements[13]!;
      cloth.update(dt, { target, forward: { x: -across.z, z: across.x }, wind: headwind(dt, spots, floor, time), floor: floor + 0.012, limbs: capsules });
      for (let i = 0; i < offset.length; i += 1) offset[i] = cloth.points[i]! - target[i]!;
      smoothCape(offset, drawn);
      for (let i = 0; i < offset.length; i += 1) drawn[i] = target[i]! + offset[i]!;
      capeNormals(target, n0);
      capeNormals(drawn, n1);
      inverse.copy(mesh.matrixWorld).invert();
      turnBack.setFromMatrix4(inverse);
      for (let i = 0; i < move.length; i += 3) {
        v.fromArray(offset, i).applyMatrix3(turnBack).toArray(move, i);
        const [ax, ay, az, bx, by, bz] = [n0[i]!, n0[i + 1]!, n0[i + 2]!, n1[i]!, n1[i + 1]!, n1[i + 2]!];
        const back = ax * bx + ay * by + az * bz < 0 ? -1 : 1;
        // (the matrix carries the model's scale; a direction must not)
        v.set(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx).multiplyScalar(back * scale).applyMatrix3(turnBack).toArray(turn, i);
      }
    },
  };
}
