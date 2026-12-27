import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLanguage, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import type { ScreenRect } from '@/features/world';
import { Icon, Text } from '@/shared/components';
import { ReactionArt } from '@/shared/venue/EmoteArt';

import { Follower, type PlayerCommand, type Tell, type VideoNow } from '../../engine/follow';
import type { Box } from '../../engine/youtube';
import { REACTIONS } from '../FilmLayer';

import type { PlayerHandle, PlayerMessage } from './player';
import { playerPage } from './playerPage';
import { VideoDesk } from './VideoDesk';
import { YoutubePlayer } from './YoutubePlayer';

const createStyles = (t: Theme) => ({
  screen: { position: 'absolute' as const, overflow: 'hidden' as const, backgroundColor: t.colors.photoStage },
  beside: { position: 'absolute' as const, flexDirection: 'row' as const, flexWrap: 'wrap' as const, justifyContent: 'flex-end' as const, gap: 7 },
  text: { color: t.colors.onHud, flexShrink: 1 },
  round: { alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.hud },
  foot: { position: 'absolute' as const, left: 0, right: 0, paddingLeft: 78, paddingRight: 10, alignItems: 'center' as const, gap: 12 },
  row: { flexDirection: 'row' as const, gap: 7, alignItems: 'center' as const },
  pill: { flexDirection: 'row' as const, gap: 8, alignItems: 'center' as const, minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: t.colors.hud },
});

interface Props {
  video: VideoNow;
  box: Box;
  /** There is room for the card with the title and the time under the player. */
  card: boolean;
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
 * YouTube's player in front of the wall screen, its own buttons switched off, and under it ours (`VideoDesk`). Nothing of ours lies on the player, and a touch on
 * it is YouTube's alone (its terms ask for both): there one may still pause, the host for everybody, a guest for themselves (engine/follow.ts).
 */
export function VideoLayer({ video, box, card, wall, wide, chatOpen, host, hidden, waiting, onTell, onBroken, onNext, onList, onReact, onLeave }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  /** Free between emotes, chat and the player when the phone lies on its side. */
  const beside = box.left - insets.left - 88;
  const handle = useRef<PlayerHandle | null>(null);
  const [follower] = useState(() => new Follower());
  const [view, setView] = useState<Follower['view']>('ok');
  /** Which showing did not work, and whether YouTube forbids it or the line is missing. */
  const [trouble, setTrouble] = useState<{ item: string; why: 'blocked' | 'network' } | null>(null);
  const [tries, setTries] = useState(0);
  const [muted, setMuted] = useState(false);
  /** For a page that is opened again. */
  const sound = useRef(false);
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
    if (m.type === 'page') return send([{ cmd: 'mute', on: sound.current }, ...follower.opened(at)]);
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
      <View style={{ position: 'absolute', top: box.top + box.height + (card ? 8 : 4), left: box.left + (wide ? 0 : 10) }} pointerEvents="box-none">
        <VideoDesk
          video={video} host={host} card={card} wide={wide} width={box.width - (wide ? 0 : 20)} muted={muted} waiting={waiting} call={call} says={says}
          onMute={() => {
            sound.current = !muted;
            setMuted(!muted);
            send([{ cmd: 'mute', on: !muted }]);
          }}
          onTell={onTell} onNext={onNext} onList={onList} onLeave={onLeave}
        />
      </View>
      {wide && !chatOpen && beside >= 95 ? <View style={[styles.beside, { top: box.top, right: window.width - box.left + 10, width: beside >= 200 ? 204 : 97 }]} pointerEvents="box-none">{reactions(45)}</View> : null}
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
