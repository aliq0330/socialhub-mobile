// The four three.js classes the Subway simulation uses, from three's own sources (the same code as the app's three build), so the
// verifier bundle does not carry the whole renderer. Used only by build-verifier.mjs as the bundle's `three`.
export { Vector3 } from 'three/src/math/Vector3.js';
export { Quaternion } from 'three/src/math/Quaternion.js';
export { Matrix4 } from 'three/src/math/Matrix4.js';
export { CatmullRomCurve3 } from 'three/src/extras/curves/CatmullRomCurve3.js';
