// Metro treats .glb (binary glTF, used by the 3D character spike) as a bundled asset.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
if (!config.resolver.assetExts.includes('glb')) config.resolver.assetExts.push('glb');
// .bin: the avatar creator's sparse shape morph targets (assets/avatar-creator/<sex>/shapes.bin).
if (!config.resolver.assetExts.includes('bin')) config.resolver.assetExts.push('bin');

module.exports = config;
