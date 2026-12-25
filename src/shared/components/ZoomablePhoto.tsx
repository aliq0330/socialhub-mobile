import { ScrollView } from 'react-native';

import { Photo } from './Photo';

/** One photo of a full-screen viewer. iOS zooms the content of a ScrollView with two fingers natively; other platforms show the photo as is. */
export function ZoomablePhoto({ url, label, width, height }: { url: string | undefined; label: string; width: number; height: number }) {
  return (
    <ScrollView
      style={{ width, height }}
      contentContainerStyle={{ width, height, alignItems: 'center', justifyContent: 'center' }}
      maximumZoomScale={4}
      minimumZoomScale={1}
      centerContent
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      bouncesZoom
    >
      {url ? <Photo source={{ uri: url }} style={{ width, height }} resizeMode="contain" accessibilityLabel={label} /> : null}
    </ScrollView>
  );
}
