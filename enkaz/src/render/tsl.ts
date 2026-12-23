/**
 * three.js' shading language with one plain type. Its own types follow every swizzle and vector size and reject correct shaders in many
 * places; `Sh` says only what is always true here: a shader value can be combined with others through named methods.
 */
import * as T from 'three/tsl';

export type Arg = Sh | number | boolean | string | object | null | undefined;
type Names = 'x' | 'y' | 'z' | 'w' | 'r' | 'g' | 'b' | 'a' | 'xy' | 'xz' | 'yz' | 'zy' | 'zx' | 'yx' | 'zw' | 'xyz' | 'zyx' | 'yzx' | 'zxy' | 'xzy' | 'rgb' | 'rg'
  | 'add' | 'sub' | 'mul' | 'div' | 'negate' | 'abs' | 'sin' | 'cos' | 'exp' | 'pow' | 'sqrt' | 'floor' | 'fract' | 'max' | 'min' | 'mod' | 'clamp' | 'saturate' | 'oneMinus' | 'normalize' | 'length' | 'dot'
  | 'toVar' | 'toConst' | 'assign' | 'addAssign' | 'subAssign' | 'mulAssign' | 'lessThan' | 'greaterThan' | 'greaterThanEqual' | 'lessThanEqual' | 'equal' | 'and' | 'or' | 'not' | 'select' | 'element' | 'depth' | 'level' | 'bias' | 'sample' | 'toInt' | 'toFloat' | 'fwidth' | 'dFdx' | 'dFdy' | 'getTextureNode' | 'uvNode';
export type Sh = ((...a: Arg[]) => Sh) & { readonly [K in Names]: Sh };
type Make = (...a: Arg[]) => Sh;
type Build = (f: (args: Sh[]) => Sh | void) => (...a: Arg[]) => Sh;
/** A uniform keeps its value where the simulation can write it. */
export type Uni<V> = Sh & { value: V };

const t = T as unknown as Record<string, Make>;
const get = (k: string): Make => { const f = t[k]; if (f === undefined) throw new Error(`three/tsl has no ${k}`); return f; };
const val = (k: string): Sh => get(k) as unknown as Sh;

export const Fn = get('Fn') as unknown as Build;
export const uniform = get('uniform') as unknown as <V>(v: V) => Uni<V>;
export const [float, int, vec2, vec3, vec4, color, mat3, bool] = ['float', 'int', 'vec2', 'vec3', 'vec4', 'color', 'mat3', 'bool'].map(get) as [Make, Make, Make, Make, Make, Make, Make, Make];
export const [mix, clamp, smoothstep, step, min, max, abs, sin, cos, atan, floor, fract, pow, exp, sqrt, length, dot, cross, normalize, reflect, sign, mod, select] =
  ['mix', 'clamp', 'smoothstep', 'step', 'min', 'max', 'abs', 'sin', 'cos', 'atan', 'floor', 'fract', 'pow', 'exp', 'sqrt', 'length', 'dot', 'cross', 'normalize', 'reflect', 'sign', 'mod', 'select'].map(get) as unknown as Make[] & { length: 23 } as [Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make];
export const [attribute, varying, texture, uniformArray, If, Loop, hash, reflector, pass, renderOutput, dFdx, dFdy, output] =
  ['attribute', 'varying', 'texture', 'uniformArray', 'If', 'Loop', 'hash', 'reflector', 'pass', 'renderOutput', 'dFdx', 'dFdy', 'output'].map(get) as [Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Make, Sh];
export const uv = get('uv');
export const [positionLocal, positionGeometry, positionWorld, normalLocal, normalGeometry, normalWorld, cameraPosition, screenUV, instanceIndex, vertexIndex, positionView, frontFacing, modelWorldMatrix, cameraViewMatrix, cameraProjectionMatrix, modelNormalMatrix, screenCoordinate] =
  ['positionLocal', 'positionGeometry', 'positionWorld', 'normalLocal', 'normalGeometry', 'normalWorld', 'cameraPosition', 'screenUV', 'instanceIndex', 'vertexIndex', 'positionView', 'frontFacing', 'modelWorldMatrix', 'cameraViewMatrix', 'cameraProjectionMatrix', 'modelNormalMatrix', 'screenCoordinate'].map(val) as [Sh, Sh, Sh, Sh, Sh, Sh, Sh, Sh, Sh, Sh, Sh, Sh, Sh, Sh, Sh, Sh, Sh];
