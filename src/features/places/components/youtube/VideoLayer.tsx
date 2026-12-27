import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLanguage, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import type { ScreenRect } from '@/features/world';
import { Icon, Text, type IconName } from '@/shared/components';
import { ReactionArt } from '@/shared/venue/EmoteArt';

import { Follower, type PlayerCommand, type Tell, type VideoNow } from '../../engine/follow';
import type { Box } from '../../engine/youtube';
import { REACTIONS } from '../FilmLayer';

import type { PlayerHandle, PlayerMessage } from './player';
import { playerPage } from './playerPage';
import { YoutubePlayer } from './YoutubePlayer';

const createStyles = (t: Theme) => ({
  screen: { position: 'absolute' as const, overflow: 'hidden' as const, backgroundColor: t.colors.photoStage },
  desk: { position: 'absolute' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, height: 46, paddingTop: 2 },
  text: { color: t.colors.onHud, flexShrink: 1 },
  line: { flex: 1, minWidth: 0, minHeight: 40, justifyContent: 'center' as const, paddingHorizontal: 14, borderRadius: 20, backgroundColor: t.colors.hud },
  call: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, backgroundColor: t.colors.primary },
  round: { alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.hud },
  foot: { position: 'absolute' as const, left: 0, right: 0, paddingLeft: 78, paddingRight: 10, alignItems: 'center' as const, gap: 12 },
  row: { flexDirection: 'row' as const, gap: 7, alignItems: 'center' as const },
  pill: { flexDirection: 'row' as const, gap: 8, alignItems: 'center' as const, minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: t.colors.hud },
});

interface Props {
  video: VideoNow;
  box: Box;
  /** Where the wall screen of the hall lies on the phone: dark round the player. */
  wall: ScreenRect | null;
  wide: boolean;
  chatOpen: boolean;
  host: boolean;
  /** Something with its own sound lies over the player. */
  hidden: boolean;
  waiting: number;
  onTell: (t: Tell) => void;
  /** YouTube does not let this video be shown here. */
  onBroken: (item: string) => void;
  onNext: () => void;
  onList: () => void;
  onReact: (id: string) => void;
  onLeave: () => void;
}

/**
 * YouTube's player in front of the wall screen, and under it what belongs to the room. Nothing of ours lies on the player: its own bar is there for the sound,
 * the full screen and, for the host, for pausing and jumping, which everybody then follows (engine/follow.ts).
 */
export function VideoLayer({ video, box, wall, wide, chatOpen, host, hidden, waiting, onTell, onBroken, onNext, onList, onReact, onLeave }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  const handle = useRef<PlayerHandle | null>(null);
  const [follower] = useState(() => new Follower());
  const [view, setView] = useState<Follower['view']>('ok');
  /** Which showing did not work, and whether YouTube forbids it or the line is missing. */
  const [trouble, setTrouble] = useState<{ item: string; why: 'blocked' | 'network' } | null>(null);
  const [tries, setTries] = useState(0);
  const refused = useRef('');
  const now = useRef({ video, onTell, onBroken, host });
  now.current = { video, onTell, onBroken, host };
  follower.host = host;

  const send = useCallback((cs: readonly PlayerCommand[]) => {
    for (const c of cs) handle.current?.send(c);
  }, []);
  useEffect(() => send(follower.setRoom(video, Date.now())), [follower, send, video]);
  useEffect(() => send(follower.setHidden(hidden, Date.now())), [follower, send, hidden]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => send(follower.setFront(s === 'active', Date.now())));
    return () => sub.remove();
  }, [follower, send]);

  const onMessage = useCallback((m: PlayerMessage) => {
    const at = Date.now();
    if (m.type === 'page') return send(follower.opened(at));
    if (m.type === 'at') {
      if (m.video !== now.current.video.video) return undefined;
      const a = follower.report(m, at);
      send(a.commands);
      for (const x of a.tells) now.current.onTell(x);
      setView(follower.view);
      if (m.state === 1) setTrouble(null);
    } else if (m.type === 'error') {
      if (m.video && m.video !== now.current.video.video) return undefined;
      const blocked = [2, 100, 101, 150].includes(m.code);
      const { item } = now.current.video;
      // YouTube sometimes refuses once and plays the next time: only a second refusal counts
      if (blocked && refused.current !== item) {
        refused.current = item;
        setTimeout(() => send(follower.opened(Date.now())), 1200);
        return undefined;
      }
      setTrouble({ item, why: blocked ? 'blocked' : 'network' });
      if (blocked && now.current.host) now.current.onBroken(item);
    }
    return undefined;
  }, [follower, send]);
  const onFailed = useCallback(() => setTrouble({ item: now.current.video.item, why: 'network' }), []);

  const why = trouble?.item === video.item ? trouble.why : null;
  const small = wide ? 38 : 42;
  const round = (icon: IconName, label: string, onPress: () => void, count = 0) => (
    <Pressable key={icon} style={({ pressed }) => [styles.round, { width: count ? small + 14 : small, height: small, borderRadius: small / 2, flexDirection: 'row', gap: 3 }, pressed && { opacity: 0.7 }]} hitSlop={3} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Icon name={icon} size={19} color={colors.onHud} />
      {count ? <Text variant="captionStrong" style={styles.text}>{count}</Text> : null}
    </Pressable>
  );
  const reactions = (size: number) => REACTIONS.map((id) => (
    <Pressable key={id} style={({ pressed }) => [styles.round, { width: size, height: size, borderRadius: size / 2 }, pressed && { transform: [{ scale: 0.88 }] }]} onPress={() => onReact(id)} accessibilityRole="button" accessibilityLabel={t(`places.cinema.reactions.${id}`)}>
      <ReactionArt id={id} size={Math.round(size * 0.66)} />
    </Pressable>
  ));
  const call = why === 'network' ? { icon: 'refresh' as const, label: t('common.shared.tryAgain'), act: () => { setTrouble(null); setTries((n) => n + 1); } }
    : view === 'held' ? { icon: 'play' as const, label: t('places.youtube.catchUp'), act: () => { send(follower.resume(Date.now())); setView('ok'); } } : null;
  const says = why === 'blocked' ? t('places.youtube.errors.blocked') : view === 'blocked' ? t('places.youtube.touch') : !video.playing ? t(host ? 'places.youtube.paused' : 'places.youtube.pausedByHost') : null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {wall ? <View style={[styles.screen, wall]} pointerEvents="none" /> : null}
      <View style={[styles.screen, box]}>
        <YoutubePlayer key={tries} address={playerPage(language)} handle={handle} onMessage={onMessage} onFailed={onFailed} />
      </View>
      <View style={[styles.desk, { top: box.top + box.height + 4, left: box.left + (wide ? 0 : 10), width: box.width - (wide ? 0 : 20) }, wide && { justifyContent: 'flex-end' }]} pointerEvents="box-none">
        {call ? (
          <Pressable style={[styles.line, styles.call]} onPress={call.act} accessibilityRole="button">
            <Icon name={call.icon} size={17} color={colors.onPrimary} />
            <Text variant="captionStrong" numberOfLines={1} style={{ color: colors.onPrimary, flexShrink: 1 }}>{call.label}</Text>
          </Pressable>
        ) : says || !wide ? (
          <View style={styles.line}><Text variant="captionStrong" numberOfLines={1} style={styles.text} accessibilityLiveRegion="polite">{says ?? video.title}</Text></View>
        ) : box.width >= 380 ? reactions(small) : null}
        {host ? round(video.playing ? 'pause' : 'play', t(video.playing ? 'places.youtube.pause' : 'places.youtube.resume'), () => onTell({ act: video.playing ? 'pause' : 'resume', item: video.item, value: -1 })) : null}
        {host ? round('skip-next', t('places.youtube.next'), onNext) : null}
        {round('list', t('places.youtube.list'), onList, waiting)}
        {wide ? round('eye-off', t('places.cinema.lookAround'), onLeave) : null}
      </View>
      {wide || chatOpen ? null : (
        <View style={[styles.foot, { bottom: insets.bottom + 18 }]} pointerEvents="box-none">
          <View style={styles.row}>{reactions(48)}</View>
          <Pressable style={styles.pill} onPress={onLeave} accessibilityRole="button">
            <Icon name="eye-off" size={18} color={colors.onHud} />
            <Text variant="captionStrong" style={styles.text}>{t('places.cinema.lookAround')}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
