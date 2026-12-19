import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, Image, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { IconButton, Text } from '@/shared/components';

import { mediaKey, useMediaUrls, usePost } from '../hooks/postQueries';
import type { PostMedia } from '../types';

function Zoomable({ url, label, width, height }: { url: string | undefined; label: string; width: number; height: number }) {
  // iOS zooms the content of a ScrollView with two fingers natively (pinch, double-tap to zoom out); other platforms show the photo as is.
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
      {url ? <Image source={{ uri: url }} style={{ width, height }} resizeMode="contain" accessibilityLabel={label} accessibilityIgnoresInvertColors /> : null}
    </ScrollView>
  );
}

/** Full-screen viewer of the photos of one post: swipe sideways between photos, pinch to zoom, close button top right. */
export function PostMediaScreen({ postId, index }: { postId: string; index: number }) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const post = usePost(postId);
  const photos: PostMedia[] = (post.data?.media ?? []).filter((m) => m.kind === 'image');
  const urls = useMediaUrls(photos);
  const start = Math.min(Math.max(index, 0), Math.max(photos.length - 1, 0));
  const [current, setCurrent] = useState(start);
  const list = useRef<FlatList<PostMedia>>(null);

  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => setCurrent(Math.round(e.nativeEvent.contentOffset.x / width));
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={{ flex: 1, backgroundColor: colors.feature }}>
      <FlatList
        ref={list}
        data={photos}
        keyExtractor={mediaKey}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={photos.length > 0 ? start : undefined}
        getItemLayout={(_d, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={onEnd}
        renderItem={({ item, index: i }) => <Zoomable url={urls[mediaKey(item)]} label={t('posts.card.photoOf', { index: i + 1, total: photos.length })} width={width} height={height} />}
      />
      <View style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }} pointerEvents="box-none">
        <View style={{ minHeight: 44, justifyContent: 'center' }}>
          {photos.length > 1 ? (
            <Text variant="captionStrong" style={{ color: colors.onFeature }} accessibilityLiveRegion="polite">
              {t('posts.viewer.counter', { index: current + 1, total: photos.length })}
            </Text>
          ) : null}
        </View>
        <IconButton icon="close" variant="hud" label={t('common.shared.close')} onPress={close} />
      </View>
    </View>
  );
}
