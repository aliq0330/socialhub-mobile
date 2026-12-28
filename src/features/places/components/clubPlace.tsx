import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeOut, ZoomIn, useReducedMotion } from 'react-native-reanimated';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { WORLD_PLACE_NOTHING, type PlaceContext, type PlaceView } from '@/features/world';
import { Confetti, Icon, Text } from '@/shared/components';
import { ThumbButton } from '@/shared/venue/ThumbButton';

import { beatOf, djTitle, energyOf, heartsNeeded, LIGHTS, type ClubNow } from '../engine/club';
import { trackOf, trackUrl } from '../engine/tracks';
import { useOnce } from '../hooks/useOnce';
import { usePlaceMusic } from '../hooks/usePlaceMusic';
import { usePlaceState } from '../hooks/usePlaceState';
import { places } from '../services/placesService';

import { DeskSheet } from './DeskSheet';
import { TreatSheet, useTreats } from './Treats';

const DESK = { x: 0, z: 8.6, reach: 3 };
const BAR = { x: 8.6, z: -1.2, reach: 3.2 };
/** Half the dance floor. */
const FLOOR = 5.4;
/** One dance for the whole floor per track: whoever joins in does the same steps in the same bar. */
const DANCES = ['shuffle', 'dance', 'robot', 'twist', 'samba', 'macarena', 'salsa'] as const;
const LEVEL = 0.75;

const createStyles = (t: Theme) => ({
  bar: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, alignSelf: 'center' as const, maxWidth: '100%' as const, minHeight: 46, paddingLeft: 14, paddingRight: 5, borderRadius: 23, backgroundColor: t.colors.hud, overflow: 'hidden' as const },
  text: { flexShrink: 1, minWidth: 0, maxWidth: 200 },
  title: { color: t.colors.onHud },
  sub: { color: t.colors.onHud, opacity: 0.75, fontSize: 11, lineHeight: 14 },
  heart: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5, height: 36, minWidth: 58, justifyContent: 'center' as const, borderRadius: 18, paddingHorizontal: 11, backgroundColor: t.colors.primary },
  given: { backgroundColor: t.colors.surfaceSecondary },
  count: { fontVariant: ['tabular-nums' as const] },
  energy: { position: 'absolute' as const, left: 0, bottom: 0, height: 3, backgroundColor: t.colors.primary },
  shout: { position: 'absolute' as const, alignSelf: 'center' as const, top: '30%' as const, paddingHorizontal: 28, paddingVertical: 14, borderRadius: 28, backgroundColor: t.colors.hud },
  shoutText: { color: t.colors.onHud, textAlign: 'center' as const },
});

/** What plays, who plays it, and the flame to give. The line at the bottom fills until the hall goes wild. */
function NowPlaying({ club, meId, onOpen, onLike }: { club: ClubNow; meId: string; onOpen: () => void; onLike: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const track = trackOf(club.track);
  const own = club.dj?.id === meId;
  return (
    <View style={[styles.bar, !club.dj && { paddingRight: 16 }]}>
      <Pressable style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }} onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${track?.title ?? ''}. ${club.dj ? club.dj.name : t('places.club.radio')}. ${t('places.club.desk')}`}>
        <Icon name="music" size={18} color={colors.onHud} />
        <View style={styles.text}>
          <Text variant="captionStrong" numberOfLines={1} style={styles.title}>{track?.title ?? ''}</Text>
          <Text variant="caption" numberOfLines={1} style={styles.sub}>{club.dj ? `${own ? t('common.shared.you') : club.dj.name} · ${t(`places.club.titles.${djTitle(club.djLikes).id}`)}` : t('places.club.radioHint')}</Text>
        </View>
      </Pressable>
      {club.dj ? (
        <Pressable style={[styles.heart, (club.liked || own) && styles.given]} disabled={club.liked || own} onPress={onLike} accessibilityRole="button" accessibilityState={{ disabled: club.liked || own }} accessibilityLabel={t('places.club.like', { count: club.likes })}>
          <Icon name="flame" size={17} color={club.liked || own ? colors.text : colors.onPrimary} />
          <Text variant="captionStrong" style={[styles.count, { color: club.liked || own ? colors.text : colors.onPrimary }]}>{club.likes}</Text>
        </Pressable>
      ) : null}
      {club.dj ? <View style={[styles.energy, { width: `${Math.round(Math.min(1, club.likes / heartsNeeded(club.crowd)) * 100)}%` }]} /> : null}
    </View>
  );
}

/** The night club (docs/PLACES.md §5): one desk, a queue of DJs, the same music at the same second for everybody, light in time with it. */
export function useClubPlace(c: PlaceContext): PlaceView {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const [sheet, setSheet] = useState<'none' | 'desk' | 'treat'>('none');
  const [music, setMusic] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const state = usePlaceState(c, 'club', places.club, 20_000, ['club']);
  const treat = useTreats(c);
  const club = state.data ?? null;
  const now = Date.now();
  usePlaceMusic(club?.track && music && !c.covered ? trackUrl(club.track) : null, club?.startedAt ?? 0, LEVEL);

  // The next track: asked for as soon as this one is over.
  const over = !!club && now > club.endsAt + 300;
  const again = state.again;
  useEffect(() => {
    if (!over || c.covered) return undefined;
    again();
    const id = setInterval(again, 3000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `again` is new on every render
  }, [over, c.covered]);

  const act = async (what: string, value: unknown = null) => {
    setBusy(true);
    setError(null);
    const r = await places.clubDo(c.room.room.id, what, value);
    setBusy(false);
    if (!r.ok) {
      if (sheet === 'desk') setError(r.message);
      else c.toast(r.message);
      return;
    }
    if (r.value) state.put(r.value);
    // in the queue, or already playing: back to the floor
    if (what === 'join') setSheet('none');
  };

  const self = c.frame?.self ?? null;
  const standing = !!self && !c.ghost && self.movement !== 'sit';
  const onFloor = standing && Math.abs(self.x) < FLOOR && Math.abs(self.z) < FLOOR;
  // "Hands up": everybody who stands does it, wherever they are.
  const hands = club?.handsAt ?? null;
  const handsNow = hands !== null && now >= hands && now < hands + 5000;
  useOnce(handsNow, () => {
    if (standing) c.engine?.emote('magic');
  });
  const burst = club?.burstAt ?? null;
  const burstNow = burst !== null && now >= burst && now < burst + 6000;
  useOnce(burstNow, () => c.toast(t('places.club.wild')));
  const joining = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (joining.current) clearTimeout(joining.current);
  }, []);

  if (!c.live || !self) return WORLD_PLACE_NOTHING;

  /** Steps in at the next bar of four beats: everybody on the floor moves together. */
  const dance = () => {
    if (!club) return;
    const { bpm, beatAt } = beatOf(club);
    const bar = (4 * 60_000) / bpm;
    const wait = bar - ((((Date.now() - beatAt) % bar) + bar) % bar);
    const id = DANCES[club.play % DANCES.length]!;
    if (joining.current) clearTimeout(joining.current);
    joining.current = setTimeout(() => c.engine?.emote(id), wait);
  };
  const atDesk = Math.hypot(self.x - DESK.x, self.z - DESK.z) < DESK.reach;
  const atBar = Math.hypot(self.x - BAR.x, self.z - BAR.z) < BAR.reach;
  const next = club?.queue.filter((q) => q.id !== club.dj?.id).length ?? 0;
  return {
    scene: {
      mood: club ? { colors: LIGHTS[club.light] ?? LIGHTS[0]!, ...beatOf(club), energy: burstNow ? 1 : energyOf(club), fog: club.fog } : null,
      boards: club ? [{ id: 'desk', x: DESK.x, y: 3.1, z: DESK.z + 1.6, title: club.dj ? t('places.club.djName', { name: club.dj.name }) : t('places.club.deskFree'), note: next > 0 ? t('places.club.waiting', { count: next }) : t('places.club.deskHint'), tone: club.dj ? 'live' : 'wait' }] : [],
      onSelectBoard: () => setSheet('desk'),
    },
    banner: club ? <NowPlaying club={club} meId={c.me.userId} onOpen={() => setSheet('desk')} onLike={() => void act('like')} /> : null,
    actions: (
      <>
        {atBar && !c.ghost ? <ThumbButton icon="cafe" label={t('places.treat.order')} onPress={() => setSheet('treat')} /> : null}
        {atDesk && !c.ghost ? <ThumbButton main icon="music" label={club?.dj?.id === c.me.userId ? t('places.club.desk') : t('places.club.goUp')} onPress={() => setSheet('desk')} /> : null}
        {onFloor && !c.ghost ? <ThumbButton main icon="sparkles" label={t('places.club.dance')} onPress={dance} /> : null}
      </>
    ),
    overlay: (
      <>
        {burstNow ? <View style={StyleSheet.absoluteFill} pointerEvents="none"><Confetti key={burst} colors={LIGHTS[5]!} /></View> : null}
        {handsNow ? (
          <Animated.View key={hands} pointerEvents="none" entering={reduce ? undefined : ZoomIn.springify().damping(9)} exiting={reduce ? undefined : FadeOut} style={[styles.shout, { borderColor: colors.primary }]}>
            <Text variant="heading" style={styles.shoutText}>{t('places.club.handsUp')}</Text>
          </Animated.View>
        ) : null}
        {treat}
        <DeskSheet club={club} meId={c.me.userId} visible={sheet === 'desk'} busy={busy} error={error} onDo={(a, v) => void act(a, v)} onClose={() => { setError(null); setSheet('none'); }} />
        <TreatSheet c={c} venue="nightclub" visible={sheet === 'treat'} onClose={() => setSheet('none')} />
      </>
    ),
    menu: [
      { key: 'desk', icon: 'music', label: t('places.club.desk'), onPress: () => setSheet('desk') },
      { key: 'music', icon: music ? 'volume-off' : 'music', label: t(music ? 'places.club.mute' : 'places.club.unmute'), onPress: () => setMusic((m) => !m) },
      ...(c.ghost ? [] : [{ key: 'treat', icon: 'cafe' as const, label: t('places.treat.order'), onPress: () => setSheet('treat') }]),
    ],
  };
}
