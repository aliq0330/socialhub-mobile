import { router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { IconButton, ZoomablePhoto } from '@/shared/components';

import { attachmentKey, useAttachmentUrls } from '../hooks/useAttachmentUrls';
import type { Attachment } from '../types';

/** A photo of a chat over the whole screen, pinch to zoom. Only somebody who may read the chat gets a working address for it (signed URL). */
export function ChatPhotoScreen({ bucket, path }: { bucket: string; path: string }) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const files = useMemo(() => [{ bucket, path } as Attachment], [bucket, path]);
  const url = useAttachmentUrls(files)[attachmentKey({ bucket, path })];
  return (
    <View style={{ flex: 1, backgroundColor: colors.photoStage }}>
      <ZoomablePhoto url={url} label={t('messages.list.previewPhoto')} width={width} height={height} />
      {url ? null : <ActivityIndicator color={colors.onPhoto} style={{ position: 'absolute', top: height / 2 - 10, alignSelf: 'center' }} />}
      <View style={{ position: 'absolute', top: insets.top + 4, left: 16 }}>
        <IconButton icon="close" variant="onPhoto" label={t('common.shared.close')} onPress={() => (router.canGoBack() ? router.back() : router.replace(ROUTES.messages))} />
      </View>
    </View>
  );
}
