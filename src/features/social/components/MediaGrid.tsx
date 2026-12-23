import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { router } from 'expo-router';
import { Image, Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';
import { useDoubleTap } from '@/shared/hooks';

import { mediaKey, useMediaUrls } from '../hooks/postQueries';
import type { PostMedia } from '../types';

const GAP = 3;

function clampRatio(m: PostMedia, min: number, max: number, fallback: number): number {
  return m.width && m.height ? Math.min(Math.max(m.width / m.height, min), max) : fallback;
}

function Placeholder({ failed }: { failed?: boolean }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSecondary, gap: 4 }}>
      <Icon name="image" size={26} tone="muted" />
      {failed ? <Text variant="caption" tone="muted">{t('posts.card.mediaMissing')}</Text> : null}
    </View>
  );
}

function PhotoTile({ url, index, total, onOpen, onDoubleTap }: { url: string | undefined; index: number; total: number; onOpen?: () => void; onDoubleTap?: () => void }) {
  const t = useT();
  // One tap opens the photo, two like the post (then the first one waits a moment to see whether a second comes).
  const tap = useDoubleTap(() => onDoubleTap?.(), onOpen);
  const [failed, setFailed] = useState(false);
  const label = t('posts.card.photoOf', { index: index + 1, total });
  return (
    <Pressable
      style={{ flex: 1 }}
      disabled={!onOpen || !url || failed}
      onPress={onDoubleTap ? tap : onOpen}
      accessibilityRole={onOpen ? 'imagebutton' : 'image'}
      accessibilityLabel={label}
      accessibilityHint={onOpen ? t('posts.viewer.openHint') : undefined}
    >
      {url && !failed ? (
        <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" onError={() => setFailed(true)} accessibilityIgnoresInvertColors />
      ) : (
        <Placeholder failed={failed} />
      )}
    </Pressable>
  );
}

/** A video starts as a tile with a play button; the player (and its network use) is created only when it is pressed. */
function VideoTile({ url }: { url: string | undefined }) {
  const t = useT();
  const { colors } = useTheme();
  const [playing, setPlaying] = useState(false);
  if (!playing || !url) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('posts.card.playVideo')}
        onPress={() => url && setPlaying(true)}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.stage[0] }}
      >
        <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.hud }}>
          <Icon name="play" size={28} color={colors.onHud} filled />
        </View>
      </Pressable>
    );
  }
  return <ActiveVideo url={url} />;
}

function ActiveVideo({ url }: { url: string }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.play();
  });
  return <VideoView player={player} style={{ width: '100%', height: '100%' }} nativeControls contentFit="contain" />;
}

/**
 * The files of a post. In the feed (`full` off) one to four photos form a compact grid; on the post page (`full`) every photo
 * is shown at its own proportions. Files are private: each one is shown from a short-lived signed URL.
 */
export function MediaGrid({ media, full = false, postId, height, onDoubleTap }: { media: readonly PostMedia[]; full?: boolean; postId?: string; height?: number; onDoubleTap?: () => void }) {
  const { colors } = useTheme();
  const urls = useMediaUrls(media);
  if (media.length === 0) return null;
  const url = (m: PostMedia) => urls[mediaKey(m)];
  const frame = { overflow: 'hidden' as const, backgroundColor: colors.surfaceSecondary };

  const first = media[0]!;
  // A fixed height (the cards of the design): the first picture, the others behind "+n" (the viewer pages through all of them).
  if (height !== undefined && first.kind !== 'video') {
    return (
      <View style={[frame, { height, borderRadius: full ? 24 : 18 }]}>
        <PhotoTile url={url(first)} index={0} total={media.length} onOpen={full && postId ? () => router.push(ROUTES.postMedia(postId, 0)) : undefined} onDoubleTap={onDoubleTap} />
        {media.length > 1 ? (
          <View pointerEvents="none" style={{ position: 'absolute', right: 8, bottom: 8, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.hud }}>
            <Text variant="captionStrong" style={{ color: colors.onHud }}>+{media.length - 1}</Text>
          </View>
        ) : null}
      </View>
    );
  }
  if (first.kind === 'video') {
    return (
      <View style={[frame, height !== undefined ? { borderRadius: 18, height } : { borderRadius: 14, aspectRatio: clampRatio(first, 0.6, 1.9, 16 / 9) }]}>
        <VideoTile url={url(first)} />
      </View>
    );
  }

  if (full) {
    return (
      <View style={{ gap: GAP }}>
        {media.map((m, i) => (
          <View key={mediaKey(m)} style={[frame, { borderRadius: 14, aspectRatio: clampRatio(m, 0.6, 1.9, 4 / 3) }]}>
            <PhotoTile url={url(m)} index={i} total={media.length} onOpen={postId ? () => router.push(ROUTES.postMedia(postId, i)) : undefined} onDoubleTap={onDoubleTap} />
          </View>
        ))}
      </View>
    );
  }

  const tile = (m: PostMedia, i: number, style: object) => (
    <View key={mediaKey(m)} style={[frame, style]}>
      <PhotoTile url={url(m)} index={i} total={media.length} />
    </View>
  );

  if (media.length === 1) return <View style={[frame, { borderRadius: 14, aspectRatio: clampRatio(first, 0.8, 1.6, 4 / 3) }]}><PhotoTile url={url(first)} index={0} total={1} /></View>;
  if (media.length === 2) {
    return <View style={{ flexDirection: 'row', gap: GAP, borderRadius: 14, overflow: 'hidden' }}>{media.map((m, i) => tile(m, i, { flex: 1, aspectRatio: 0.9 }))}</View>;
  }
  if (media.length === 3) {
    return (
      <View style={{ gap: GAP, borderRadius: 14, overflow: 'hidden' }}>
        {tile(media[0]!, 0, { width: '100%', aspectRatio: 16 / 9 })}
        <View style={{ flexDirection: 'row', gap: GAP }}>{media.slice(1).map((m, i) => tile(m, i + 1, { flex: 1, aspectRatio: 1 }))}</View>
      </View>
    );
  }
  return (
    <View style={{ gap: GAP, borderRadius: 14, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', gap: GAP }}>{media.slice(0, 2).map((m, i) => tile(m, i, { flex: 1, aspectRatio: 1 }))}</View>
      <View style={{ flexDirection: 'row', gap: GAP }}>{media.slice(2, 4).map((m, i) => tile(m, i + 2, { flex: 1, aspectRatio: 1 }))}</View>
    </View>
  );
}
