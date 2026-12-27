import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Slider, Text, type IconName } from '@/shared/components';

import { positionAt, type Tell, type VideoNow } from '../../engine/follow';
import { clockOf, JUMP } from '../../engine/youtube';

const createStyles = (t: Theme) => ({
  card: { backgroundColor: t.colors.hud, borderRadius: 24, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 },
  spread: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const },
  text: { color: t.colors.onHud, flexShrink: 1 },
  time: { color: t.colors.onHud, fontVariant: ['tabular-nums' as const], opacity: 0.8 },
  bar: { flex: 1, minWidth: 0 },
  rail: { height: 4, borderRadius: 2, overflow: 'hidden' as const, backgroundColor: withAlpha(t.colors.onHud, 0.25) },
  done: { height: 4, borderRadius: 2, backgroundColor: t.colors.primary },
  line: { flex: 1, minWidth: 0, minHeight: 40, justifyContent: 'center' as const, paddingHorizontal: 14, borderRadius: 20 },
  call: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, backgroundColor: t.colors.primary },
  round: { flexDirection: 'row' as const, gap: 3, alignItems: 'center' as const, justifyContent: 'center' as const },
  ten: { position: 'absolute' as const, fontSize: 8, lineHeight: 10, fontWeight: '800' as const, color: t.colors.onHud, paddingTop: 2 },
});

interface Props {
  video: VideoNow;
  host: boolean;
  /** Upright with room: a card with the title, the bar and the buttons. Otherwise one row. */
  card: boolean;
  wide: boolean;
  width: number;
  muted: boolean;
  waiting: number;
  /** What the player cannot do by itself (catch up, try again). */
  call: { icon: IconName; label: string; act: () => void } | null;
  /** What there is to say instead of the title. */
  says: string | null;
  onMute: () => void;
  onTell: (t: Tell) => void;
  onNext: () => void;
  onList: () => void;
  onLeave: () => void;
}

/** The room's own buttons, always under YouTube's player and never on it. The host leads everybody; a guest has the sound of their own phone. */
export function VideoDesk({ video, host, card, wide, width, muted, waiting, call, says, onMute, onTell, onNext, onList, onLeave }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  /** Where the finger wants to go. The room hears of it when the finger has come to rest, so a drag is one jump and not fifty. */
  const [goal, setGoal] = useState<{ item: string; at: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const whole = video.seconds;
  const wanted = goal?.item === video.item ? goal.at : null;
  const at = Math.min(wanted ?? positionAt(video, Date.now()), whole ?? Infinity);
  const go = (to: number) => {
    if (whole === null) return;
    const g = { item: video.item, at: Math.max(0, Math.min(whole - 1, to)) };
    setGoal(g);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setGoal(null);
      onTell({ act: 'seek', item: g.item, value: g.at });
    }, 450);
  };

  const size = wide ? 38 : card ? 44 : 42;
  const back = card ? 'transparent' : colors.hud;
  const round = (icon: IconName, label: string, onPress: () => void, more: { count?: number; ten?: boolean; off?: boolean; main?: boolean } = {}) => {
    const s = more.main && card ? 54 : size;
    return (
      <Pressable
        key={icon}
        style={({ pressed }) => [styles.round, { width: more.count ? s + 14 : s, height: s, borderRadius: s / 2, backgroundColor: more.main ? colors.primary : back, opacity: more.off ? 0.4 : pressed ? 0.7 : 1 }]}
        hitSlop={3}
        disabled={more.off}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Icon name={icon} size={more.ten ? 27 : more.main && card ? 24 : 20} color={more.main ? colors.onPrimary : colors.onHud} />
        {more.ten ? <Text style={styles.ten}>{JUMP}</Text> : null}
        {more.count ? <Text variant="captionStrong" style={styles.text}>{more.count}</Text> : null}
      </Pressable>
    );
  };
  const mute = round(muted ? 'volume-off' : 'volume', t(muted ? 'places.youtube.unmute' : 'places.youtube.mute'), onMute);
  const list = round('list', t('places.youtube.list'), onList, { count: waiting });
  const lead = [
    round('turn-back', t('places.youtube.back'), () => go(at - JUMP), { ten: true, off: whole === null }),
    round(video.playing ? 'pause' : 'play', t(video.playing ? 'places.youtube.pause' : 'places.youtube.resume'), () => onTell({ act: video.playing ? 'pause' : 'resume', item: video.item, value: -1 }), { main: true }),
    round('turn-on', t('places.youtube.ahead'), () => go(at + JUMP), { ten: true, off: whole === null }),
    round('skip-next', t('places.youtube.next'), onNext),
  ];
  const callButton = call ? (
    <Pressable style={[styles.line, styles.call]} onPress={call.act} accessibilityRole="button">
      <Icon name={call.icon} size={17} color={colors.onPrimary} />
      <Text variant="captionStrong" numberOfLines={1} style={{ color: colors.onPrimary, flexShrink: 1 }}>{call.label}</Text>
    </Pressable>
  ) : null;
  const words = (text: string) => (
    <View style={[styles.line, { backgroundColor: back }]}>
      <Text variant="captionStrong" numberOfLines={1} style={styles.text} accessibilityLiveRegion="polite">{text}</Text>
    </View>
  );
  const part = whole ? Math.min(1, at / whole) : 0;
  const rail = (
    <View style={styles.bar}>
      {host && whole ? <Slider value={part} onChange={(v) => go(v * whole)} accessibilityLabel={t('places.youtube.where')} /> : <View style={styles.rail}><View style={[styles.done, { width: `${part * 100}%` }]} /></View>}
    </View>
  );

  if (card) {
    return (
      <View style={[styles.card, { width }]}>
        <Text variant="bodyStrong" numberOfLines={1} style={styles.text} accessibilityLiveRegion="polite">{says ?? video.title}</Text>
        <View style={[styles.row, { minHeight: host ? 44 : 30, gap: 10 }]}>
          <Text variant="caption" style={styles.time}>{clockOf(at)}</Text>
          {rail}
          {whole ? <Text variant="caption" style={styles.time}>{clockOf(whole)}</Text> : null}
        </View>
        {host && !call ? <View style={styles.spread}>{mute}{lead}{list}</View> : <View style={styles.row}>{mute}{callButton ?? words(t('places.youtube.hostLeads'))}{list}</View>}
      </View>
    );
  }
  const roomForBar = width - (host ? 7 : 3) * (size + 6) - 14 >= 90;
  return (
    <View style={[styles.row, { width, height: 46, justifyContent: wide ? 'flex-end' : 'space-between' }]} pointerEvents="box-none">
      {mute}
      {callButton ?? (says && !host ? words(says) : null)}
      {host && !call ? lead : null}
      {call || (says && !host) ? null : wide && roomForBar ? (
        <View style={[styles.row, styles.bar, { height: size, paddingHorizontal: 12, borderRadius: size / 2, backgroundColor: colors.hud }]}>
          <Text variant="caption" style={styles.time}>{clockOf(at)}</Text>
          {rail}
          {whole && width > 500 ? <Text variant="caption" style={styles.time}>{clockOf(whole)}</Text> : null}
        </View>
      ) : host ? null : words(video.title)}
      {list}
      {wide ? round('eye-off', t('places.cinema.lookAround'), onLeave) : null}
    </View>
  );
}
