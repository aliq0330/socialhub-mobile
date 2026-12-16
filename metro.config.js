// Metro treats .glb (binary glTF, used by the 3D character spike) as a bundled asset.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
if (!config.resolver.assetExts.includes('glb')) config.resolver.assetExts.push('glb');

module.exports = config;
