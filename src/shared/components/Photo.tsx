import { Image, type ImageSourcePropType, type ImageStyle, type StyleProp } from 'react-native';

import { KeptImage } from '../media/photoCache.ts';
import { photoCacheKey } from '../media/photoRules.ts';

interface PhotoProps {
  source: ImageSourcePropType;
  resizeMode?: 'cover' | 'contain';
  style?: StyleProp<ImageStyle>;
  /** Drawn out of focus (a ground made of the photo's colours). */
  blur?: number;
  accessible?: boolean;
  accessibilityLabel?: string;
  onError?: () => void;
}

/**
 * Every picture that may come over the network (a person's photo, a cover, a post). It is kept on the phone, so it is downloaded once and
 * not again each time a list is opened or its signed address changes (docs/DATA-USE.md). A picture of the app itself is drawn as before.
 */
export function Photo({ source, resizeMode = 'cover', style, blur, accessible, accessibilityLabel, onError }: PhotoProps) {
  const uri = typeof source === 'object' && 'uri' in source ? source.uri : undefined;
  const cacheKey = uri ? photoCacheKey(uri) : null;
  if (!uri || !cacheKey || !KeptImage) {
    return <Image source={source} resizeMode={resizeMode} style={style} blurRadius={blur} accessible={accessible} accessibilityLabel={accessibilityLabel} accessibilityIgnoresInvertColors onError={onError} />;
  }
  return (
    <KeptImage
      source={{ uri, cacheKey }}
      recyclingKey={cacheKey}
      cachePolicy="memory-disk"
      contentFit={resizeMode}
      style={style as never}
      blurRadius={blur}
      accessible={accessible}
      accessibilityLabel={accessibilityLabel}
      accessibilityIgnoresInvertColors
      onError={onError}
    />
  );
}
