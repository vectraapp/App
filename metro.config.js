const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// react-native-image-viewing ships only native versions of ImageItem.
// The web build uses the Android version, which only uses plain React Native components.
const upstreamResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === './components/ImageItem/ImageItem') {
    return {
      type: 'sourceFile',
      filePath: `${__dirname}/node_modules/react-native-image-viewing/dist/components/ImageItem/ImageItem.android.js`,
    };
  }
  if (upstreamResolveRequest) return upstreamResolveRequest(context, moduleName, platform);
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
