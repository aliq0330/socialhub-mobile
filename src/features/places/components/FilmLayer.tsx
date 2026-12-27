import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import type { ScreenRect } from '@/features/world';
import { countdown } from '@/features/world';
import { Icon, Text } from '@/shared/components';
import { ReactionArt } from '@/shared/venue/EmoteArt';

import { DRIFT, fitFilm, type Film } from '../engine/films';

/** What one can say without a word while the film runs. */
export const REACTIONS = ['eLaugh', 'eHeart', 'eClap', 'eSad'] as const;

const createStyles = (t: Theme) => ({
  screen: { position: 'absolute' as const, overflow: 'hidden' as const, backgroundColor: t.colors.photoStage },
  wait: { alignItems: 'center' as const, justifyContent: 'center' as const, gap: 8 },
  waitText: { color: t.colors.onPhoto },
  desk: { position: 'absolute' as const, left: 0, right: 0, alignItems: 'center' as const, gap: 12 },
  /** Upright, the room's own two buttons stand at the left edge. */
  beside: { paddingLeft: 78, paddingRight: 10 },
  line: { flexDirection: 'row' as const, justifyContent: 'center' as const, gap: 7 },
  row: { flexDirection: 'row' as const, gap: 7, alignItems: 'center' as const },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.hud },
  pill: { flexDirection: 'row' as const, gap: 8, alignItems: 'center' as const, minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: t.colors.hud },
  text: { color: t.colors.onHud },
});

/**
 * The film on the screen of the hall: the 3D view says where the wall screen lies on the phone, and the video is laid exactly over it. Everybody is at the same
 * second, counted from the server's clock; a player that has fallen behind is put right.
 */
export function FilmLayer({ film, startsAt, endsAt, rect, paused, onReact, onLeave }: { film: Film; startsAt: number; endsAt: number; rect: ScreenRect | null; paused: boolean; onReact: (id: string) => void; onLeave: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const wide = window.width > window.height;
  const [sound, setSound] = useState(true);
  const [state, setState] = useState<'loading' | 'on' | 'error'>('loading');
  const player = useVideoPlayer(film.url, (p) => {
    p.audioMixingMode = 'mixWithOthers';
    p.timeUpdateEventInterval = 0;
  });
  useEffect(() => {
    player.muted = !sound;
  }, [player, sound]);
  const wasPaused = useRef(paused);
  wasPaused.current = paused;
  useEffect(() => {
    const place = () => {
      try {
        const at = (Date.now() - startsAt) / 1000;
        if (player.status === 'error') return setState('error');
        if (wasPaused.current || at < 0) return player.pause();
        if (player.status === 'readyToPlay') {
          setState('on');
          if (at < player.duration - 0.5 && Math.abs(player.currentTime - at) > DRIFT) player.currentTime = at;
        }
        if (!player.playing && Date.now() < endsAt) player.play();
      } catch {
        /* the player is being let go of */
      }
      return undefined;
    };
    place();
    const id = setInterval(place, 1000);
    return () => clearInterval(id);
  }, [player, startsAt, endsAt]);

  const picture = rect ? fitFilm(film.ratio, rect.width, rect.height) : null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {rect && picture ? (
        <View style={[styles.screen, rect]} pointerEvents="none">
          <VideoView player={player} nativeControls={false} contentFit="contain" allowsPictureInPicture={false} style={{ position: 'absolute', ...picture }} />
          {state !== 'on' ? (
            <View style={[StyleSheet.absoluteFill, styles.wait]}>
              {state === 'loading' ? <ActivityIndicator color={colors.onPhoto} /> : <Icon name="flag" size={24} color={colors.onPhoto} />}
              <Text variant="caption" style={styles.waitText}>{state === 'loading' ? t('places.cinema.loading') : t('places.cinema.failed')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={[styles.desk, wide ? styles.line : styles.beside, { bottom: insets.bottom + (wide ? 8 : 18) }]} pointerEvents="box-none">
        <View style={styles.row}>
          {REACTIONS.map((id) => (
            <Pressable key={id} style={({ pressed }) => [styles.round, pressed && { transform: [{ scale: 0.88 }] }]} onPress={() => onReact(id)} accessibilityRole="button" accessibilityLabel={t(`places.cinema.reactions.${id}`)}>
              <ReactionArt id={id} size={32} />
            </Pressable>
          ))}
          <Pressable style={styles.round} onPress={() => setSound((s) => !s)} accessibilityRole="switch" accessibilityState={{ checked: sound }} accessibilityLabel={t('places.cinema.sound')}>
            <Icon name={sound ? 'music' : 'volume-off'} size={22} color={colors.onHud} />
          </Pressable>
        </View>
        <Pressable style={styles.pill} onPress={onLeave} accessibilityRole="button">
          <Icon name="eye-off" size={18} color={colors.onHud} />
          <Text variant="captionStrong" style={styles.text}>{t('places.cinema.lookAround')}</Text>
          <Text variant="caption" style={[styles.text, { opacity: 0.7, fontVariant: ['tabular-nums'] }]}>{countdown(endsAt - Date.now())}</Text>
        </Pressable>
      </View>
    </View>
  );
}
