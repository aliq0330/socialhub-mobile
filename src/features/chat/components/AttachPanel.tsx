import { memo, useCallback, useEffect, useState, type ReactNode } from 'react';
import { BackHandler, FlatList, Linking, Pressable, View, useWindowDimensions } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { formatDateTime, formatNumber, useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Icon, LoadingState, Text, type IconName } from '@/shared/components';
import { tapFeedback } from '@/shared/utils/haptics';

import { clipLength, MAX_PICKS, panelSizes, settlePanel, togglePick } from '../domain/attachPanel';
import type { PhotoLibrary } from '../hooks/usePhotoLibrary';
import { LibraryImage, type LibraryPhoto } from '../services/photoLibrary';

const COLUMNS = 4;
/** Grabber and the row of kinds: the panel is only this high when there is no grid. */
const HEAD = 197;
/** Kinds in a row; there are at most two rows. */
const KINDS = 4;

const createStyles = (t: Theme) => ({
  panel: { marginHorizontal: -10, marginTop: 4, overflow: 'hidden' as const, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: t.colors.surface },
  grabber: { alignSelf: 'center' as const, width: 40, height: 5, borderRadius: 3, marginTop: 8, marginBottom: 12, backgroundColor: t.colors.border },
  kinds: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, rowGap: 12, paddingHorizontal: 10, paddingBottom: 14 },
  kind: { width: `${100 / KINDS}%` as const, paddingHorizontal: 4, alignItems: 'center' as const, gap: 7 },
  kindFace: { alignSelf: 'stretch' as const, height: 50, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const },
  kindName: { fontSize: 12, lineHeight: 16 },
  cell: { width: `${100 / COLUMNS}%` as const, aspectRatio: 1, padding: 1.5 },
  photo: { flex: 1, borderRadius: 6, overflow: 'hidden' as const, backgroundColor: t.colors.surfaceSecondary },
  picked: { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0, borderWidth: 3, borderRadius: 6, borderColor: t.colors.primary, backgroundColor: withAlpha(t.colors.photoStage, 0.28) },
  mark: { position: 'absolute' as const, top: 6, right: 6, width: 24, height: 24, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 1.5, borderColor: t.colors.onPhoto, backgroundColor: withAlpha(t.colors.photoStage, 0.3) },
  markOn: { borderColor: t.colors.primary, backgroundColor: t.colors.primary },
  clip: { position: 'absolute' as const, left: 5, bottom: 5, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 3, height: 18, paddingHorizontal: 6, borderRadius: 9, backgroundColor: withAlpha(t.colors.photoStage, 0.6) },
  invite: { flex: 1, paddingHorizontal: 24, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 6 },
  limited: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 44, paddingHorizontal: 16 },
  send: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingHorizontal: 14, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.surface },
});

export interface AttachKind {
  key: string;
  icon: IconName;
  label: string;
  color: string;
  onPress(): void;
}

interface CellProps {
  photo: LibraryPhoto;
  /** 0 = not chosen, else its place in the row that is sent. */
  order: number;
  onToggle(id: string): void;
}

/** One photo of the grid. A tap chooses it, the number says when it is sent. */
const PhotoCell = memo(function PhotoCell({ photo, order, onToggle }: CellProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const when = photo.takenAt ? formatDateTime(photo.takenAt) : null;
  const label = photo.video ? (when ? t('messages.attach.videoTaken', { when }) : t('messages.attach.videoPlain')) : when ? t('messages.attach.photoTaken', { when }) : t('messages.attach.photoPlain');
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: order > 0 }} onPress={() => onToggle(photo.id)} style={styles.cell}>
      <View style={styles.photo}>
        {/* The owner's photos stay out of the app's picture store on disk. */}
        {LibraryImage ? <LibraryImage source={{ uri: photo.id }} recyclingKey={photo.id} contentFit="cover" cachePolicy="memory" transition={120} style={{ flex: 1 }} /> : null}
        {order > 0 ? <View style={styles.picked} /> : null}
        {photo.video && photo.durationMs !== null ? (
          <View style={styles.clip}>
            <Icon name="play" size={9} color={colors.onPhoto} />
            <Text variant="caption" style={{ color: colors.onPhoto, fontSize: 10, lineHeight: 13 }}>{clipLength(photo.durationMs)}</Text>
          </View>
        ) : null}
        <View style={[styles.mark, order > 0 && styles.markOn]}>
          {order > 0 ? <Text variant="captionStrong" maxFontSizeMultiplier={1} style={{ color: colors.onPrimary, fontSize: 12, lineHeight: 16 }}>{formatNumber(order)}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
});

interface Props {
  kinds: readonly AttachKind[];
  library: PhotoLibrary;
  /** The keyboard was up: the panel stands in its place at once instead of growing. */
  instant: boolean;
  /** Goes down and then reports `onClosed`. */
  closing: boolean;
  onClosed(): void;
  onSend(photos: readonly LibraryPhoto[]): void;
  onLimit(message: string): void;
}

/**
 * What the + of the message box opens, in the place of the keyboard: the kinds of attachment and, under them, the phone's newest photos.
 * Its head is dragged up for more photos and down to put it away.
 */
export function AttachPanel({ kinds, library, instant, closing, onClosed, onSend, onLimit }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const still = useReducedMotion();
  const [picks, setPicks] = useState<readonly string[]>([]);

  const grid = library.access !== 'unavailable';
  const foot = Math.max(insets.bottom, 12);
  const sizes = panelSizes(window.height);
  const short = HEAD + foot;
  const rest = grid ? sizes.half : short;

  const height = useSharedValue(instant || still ? rest : 0);
  const [target, setTarget] = useState(rest);
  const start = useSharedValue(0);

  const go = useCallback(
    (to: number) => {
      const done = (finished?: boolean) => {
        'worklet';
        if (finished && to === 0) scheduleOnRN(onClosed);
      };
      height.set(withTiming(to, { duration: still ? 0 : 220, easing: Easing.out(Easing.cubic) }, done));
    },
    [height, onClosed, still],
  );

  // The place it stands at follows what is known about the library and the size of the screen.
  const [stood, setStood] = useState(rest);
  if (stood !== rest) {
    setStood(rest);
    setTarget(rest);
  }
  useEffect(() => go(closing ? 0 : target), [go, closing, target]);

  // Android: back puts the panel away before it leaves the conversation.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      go(0);
      return true;
    });
    return () => back.remove();
  }, [go]);

  const settle = (velocityY: number) => {
    const to = grid ? settlePanel(height.get(), velocityY, sizes) : height.get() < short * 0.7 || velocityY > 600 ? 0 : short;
    if (to !== 0) setTarget(to);
    go(to);
  };
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 8,
    onActivate: () => start.set(height.get()),
    onUpdate: (e) => height.set(Math.min(grid ? sizes.full : short, Math.max(0, start.get() - e.translationY))),
    onDeactivate: (e) => settle(e.velocityY),
  });
  const box = useAnimatedStyle(() => ({ height: height.value }));

  const toggle = (id: string) => {
    const next = togglePick(picks, id);
    if (next === picks) return onLimit(t('messages.attach.pickLimit', { count: MAX_PICKS }));
    tapFeedback();
    return setPicks(next);
  };
  // A photo that was deleted meanwhile is no longer part of the choice.
  const chosen = picks.flatMap((id) => library.photos.find((p) => p.id === id) ?? []);
  const large = target === sizes.full;

  let body: ReactNode = null;
  if (library.access === 'ask' || library.access === 'blocked') {
    body = (
      <View style={[styles.invite, { paddingBottom: foot }]}>
        <Text variant="bodyStrong" style={{ textAlign: 'center' }}>{t('messages.attach.recentAsk')}</Text>
        <Text variant="caption" tone="secondary" style={{ textAlign: 'center', marginBottom: 8 }}>{t('messages.attach.recentAskText')}</Text>
        {library.access === 'ask' ? <Button compact label={t('messages.attach.allow')} onPress={library.ask} /> : <Button compact variant="secondary" label={t('messages.attach.openSettings')} onPress={() => void Linking.openSettings()} />}
      </View>
    );
  } else if (library.access === 'all' || library.access === 'limited') {
    body = (
      <>
        {library.access === 'limited' ? (
          <View style={styles.limited}>
            <Text variant="caption" tone="secondary" style={{ flex: 1 }}>{t('messages.attach.limited')}</Text>
            <Button compact variant="ghost" label={t('messages.attach.chooseMore')} onPress={library.chooseMore} />
          </View>
        ) : null}
        <FlatList
          style={{ flex: 1 }}
          data={library.photos}
          extraData={picks}
          numColumns={COLUMNS}
          keyExtractor={(p) => p.id}
          renderItem={({ item }) => <PhotoCell photo={item} order={picks.indexOf(item.id) + 1} onToggle={toggle} />}
          contentContainerStyle={{ paddingHorizontal: 6, paddingBottom: chosen.length > 0 ? 8 : foot }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={16}
          windowSize={5}
          onEndReachedThreshold={1}
          onEndReached={library.loadMore}
          ListEmptyComponent={library.loading ? <View style={{ paddingHorizontal: 10 }}><LoadingState layout="list" count={2} /></View> : <Text variant="caption" tone="secondary" style={{ textAlign: 'center', paddingVertical: 28 }}>{t('messages.attach.noPhotos')}</Text>}
        />
        {chosen.length > 0 ? (
          <View style={[styles.send, { paddingBottom: foot }]}>
            <Button compact variant="ghost" label={t('messages.attach.clearPicks')} onPress={() => setPicks([])} />
            <Button compact flex icon="send" label={t('messages.attach.sendPicks', { count: chosen.length })} onPress={() => onSend(chosen)} />
          </View>
        ) : null}
      </>
    );
  }

  return (
    <GestureHandlerRootView style={{ flexGrow: 0, flexShrink: 0, flexBasis: 'auto' }}>
      <Animated.View style={[styles.panel, box]} accessibilityLabel={t('messages.attach.panel')}>
        <GestureDetector gesture={pan}>
          <View collapsable={false}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('messages.attach.resize')}
              accessibilityState={{ expanded: large }}
              disabled={!grid}
              onPress={() => setTarget(large ? sizes.half : sizes.full)}
              hitSlop={{ left: 60, right: 60, bottom: 4 }}
              style={{ alignSelf: 'center' }}
            >
              <View style={styles.grabber} />
            </Pressable>
            <View style={styles.kinds}>
              {kinds.map((k) => (
                <Pressable key={k.key} accessibilityRole="button" accessibilityLabel={k.label} onPress={k.onPress} style={({ pressed }) => [styles.kind, { opacity: pressed ? 0.75 : 1 }]}>
                  <View style={[styles.kindFace, { backgroundColor: k.color }]}>
                    <Icon name={k.icon} size={26} color={colors.onAccent} />
                  </View>
                  <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.kindName}>{k.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </GestureDetector>
        {body}
      </Animated.View>
    </GestureHandlerRootView>
  );
}
