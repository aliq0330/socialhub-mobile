// Android checks the memory of a few starts at random (GWP-ASan). Its walk over the stack runs past the end of the stack Hermes made for itself and closes
// the app seconds after the start (docs/ANDROID-EMULATOR.md). Only builds of our own are concerned, not Expo Go.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults).$['android:gwpAsanMode'] = 'never';
    return c;
  });
