// Metro treats .glb (binary glTF) and .bin (the venues' packs, tools/venues/packs.mjs) as bundled assets.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
for (const ext of ['glb', 'bin']) if (!config.resolver.assetExts.includes(ext)) config.resolver.assetExts.push(ext);

module.exports = config;
