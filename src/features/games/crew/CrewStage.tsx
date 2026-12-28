import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { useReducedMotion } from 'react-native-reanimated';
import type * as THREE from 'three';

import { pictureOf } from '@/core/gl/snapshot';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { crewCreatorConfig, useCreatorAvatarOf } from '@/features/avatar';
import { Icon, Spinner, Text, type IconName } from '@/shared/components';
import { ReactionArt } from '@/shared/venue/EmoteArt';
import { getEmote } from '@/shared/venue/emotes';

import type { Crew, CrewMember } from '../engine/crews';
import { Stage3D, type StageHandle, type StageScene } from '../kit/stage/Stage3D';
import { together } from '../kit/stage/together';
import { gameKeys, unwrap } from '../hooks/gameQueries';
import { gameName, personName } from '../labels';
import { gamesService } from '../services';

import { PLACES, PODIUM, podiumView } from './podium';
import { buildCrewStage, type CrewScene, type StageGuest } from './stage';
import type { CrewTalk } from './useCrewTalk';

// The stage is a violet picture in both themes: what stands on it keeps its own colours (`onPhoto` ...).
const createStyles = (t: Theme) => ({
  root: { overflow: 'hidden' as const, backgroundColor: t.colors.neutralAccent },
  fill: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
  waiting: { alignItems: 'center' as const, justifyContent: 'center' as const },
  place: { position: 'absolute' as const, top: 0, bottom: 0 },
  shape: { position: 'absolute' as const, opacity: 0.16 },
  plus: { position: 'absolute' as const, width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderStyle: 'dashed' as const, borderColor: withAlpha(t.colors.onPhoto, 0.75), backgroundColor: withAlpha(t.colors.photoShade, 0.35), alignItems: 'center' as const, justifyContent: 'center' as const },
  chip: { position: 'absolute' as const, height: 28, borderRadius: 14, paddingHorizontal: 6, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 4, backgroundColor: withAlpha(t.colors.photoShade, 0.6) },
  invite: { backgroundColor: t.colors.secondary },
  name: { color: t.colors.onPhoto, fontSize: 12, lineHeight: 16, flexShrink: 1 },
  over: { position: 'absolute' as const, alignItems: 'center' as const, justifyContent: 'flex-end' as const, gap: 4 },
  bubble: { maxWidth: '100%' as const, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: t.colors.onPhoto },
  bubbleText: { fontSize: 12, lineHeight: 16, color: t.colors.onMedal, textAlign: 'center' as const },
  reaction: { width: 46, height: 46, borderRadius: 23, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.onPhoto },
});

const CHIP = 28;
/** Below the podiums: the names, and air. */
const UNDER = CHIP + 18;
const SHAPE = 96 / 300;
/** The photographs already taken, by who is in them and how. */
const photos = new Map<string, string>();
const keep = (key: string, uri: string) => { photos.delete(key); photos.set(key, uri); if (photos.size > 4) photos.delete(photos.keys().next().value!); };
const OPTIONS = { quality: 'auto', resolution: 'auto', fps: '60', showFps: false } as const;

interface Props {
  /** null = nobody yet: I stand there alone. */
  crew: Crew | null;
  me: string | null;
  width: number;
  height: number;
  /** Points at the top that belong to a title. */
  top?: number;
  /** Points at the right that something else lies on. */
  right?: number;
  /** A photograph of the group (the card on the Games page): taken once for the same people, then no 3D runs. */
  still?: boolean;
  /** The colour the stage ends in at its lower edge. */
  base: string;
  talk?: Pick<CrewTalk, 'bubbles' | 'reactions' | 'dances'>;
  speaking?: readonly string[];
  onInvite?: () => void;
  onPerson?: (m: CrewMember) => void;
}

/** The group on its stage: everybody as their own avatar on a podium, a "+" where somebody is missing, names below, words and emotes above. */
export function CrewStage({ crew, me, width, height, top = 0, right = 0, still = false, base, talk, speaking, onInvite, onPerson }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const calm = useReducedMotion();
  const members = crew?.members.slice(0, PLACES) ?? [];
  const ids = crew ? members.map((m) => m.userId) : me ? [me] : [];
  const mine = useCreatorAvatarOf(crew ? null : me);
  const looks = useQuery({ queryKey: [...gameKeys.crewAvatars(crew?.id ?? ''), ids.join()], queryFn: async () => unwrap(await gamesService.crewAvatars()), enabled: !!crew, staleTime: 60_000, placeholderData: keepPreviousData });
  const waiting = crew ? looks.isPending || looks.isPlaceholderData : mine.isLoading;
  const lookOf = (id: string) => (crew ? looks.data?.[id] : mine.data?.config);
  const guests = ids.map((id, i): StageGuest => {
    const m = members[i];
    return {
      id, avatar: lookOf(id) ?? (waiting ? null : crewCreatorConfig(i)), tone: !crew || id === crew.leaderId ? 'leader' : m?.ready ? 'ready' : 'waiting',
      away: !!m && !m.here && id !== me, talking: speaking?.includes(id) ?? false, dance: talk?.dances[id]?.id ?? null,
    };
  });

  const pad = useRef({ top, right, bottom: UNDER });
  pad.current = { top, right, bottom: UNDER };
  const view = useMemo(() => podiumView(width - right, height, top, UNDER), [width, height, top, right]);
  const stage = useRef<StageHandle | null>(null);
  const scene = useRef<CrewScene | null>(null);
  const shown = useRef(guests);
  shown.current = guests;
  const focused = useIsFocused();
  const sign = JSON.stringify(guests.map((g, i) => [g.id, g.tone, g.away, g.talking, g.dance, g.avatar?.updatedAt, i]));
  useEffect(() => { scene.current?.guests(shown.current); stage.current?.wake(); }, [sign]);
  const photoKey = `${sign}|${base}|${Math.round(width)}x${Math.round(height)}`;
  const wanted = useRef(photoKey);
  wanted.current = photoKey;
  const [last, setLast] = useState<string | null>(null);
  const photo = still ? (photos.get(photoKey) ?? null) : null;
  const known = guests.every((g) => g.avatar);
  // the stage is shown when it stands, not its loading screen; a phone that gives no photograph shows the stage itself on the card too
  const [up, setUp] = useState(false);
  const [lost, setLost] = useState(false);
  const build = useCallback(async (renderer: THREE.WebGLRenderer): Promise<StageScene> => {
    const done = () => setTimeout(() => {
      const key = wanted.current;
      if (!still || !scene.current || photos.has(key) || !shown.current.every((g) => g.avatar)) return;
      scene.current.shoot();
      void pictureOf(renderer.getContext() as unknown as ExpoWebGLRenderingContext).then((uri) => { if (uri) { keep(key, uri); setLast(uri); } else setLost(true); });
    }, 60);
    const built = await buildCrewStage(renderer, { base, motion: !calm, still, done }, () => pad.current);
    built.guests(shown.current);
    await together(Promise.resolve(), built.dressed(), 6000);
    return built;
  }, [base, calm, still]);
  const onReady = useCallback((s: StageScene) => { scene.current = s as CrewScene; scene.current.guests(shown.current); stage.current?.wake(); setTimeout(() => setUp(true), 350); }, []);

  // another screen lies over this one: its own 3D view gets the whole phone
  const running = focused && (still ? known && !photo : true);
  useEffect(() => { if (!running) { scene.current = null; setUp(false); } }, [running]);
  return (
    <View style={[styles.root, { width, height }]}>
      <View style={styles.fill} pointerEvents="none">
        {photo ?? last ? <Image source={{ uri: (photo ?? last)! }} resizeMode="cover" style={styles.fill} accessibilityIgnoresInvertColors /> : null}
        {running ? <View style={[styles.fill, { opacity: still ? (lost ? 1 : 0) : up ? 1 : 0 }]}><Stage3D key={`${base}${calm}`} ref={stage} build={build} options={OPTIONS} label={t('games.group.stage', { count: ids.length })} onReady={onReady} lively part={still ? 'crew-card' : 'crew'} /></View> : null}
        {(still ? !photo && !last && !lost : !up) ? <View style={[styles.fill, styles.waiting]}><Spinner /></View> : null}
      </View>
      {view.places.map((p, i) => {
        const id = ids[i];
        const m = members[i];
        const metre = p.width / PODIUM.gap;
        const column = { left: p.x - p.width / 2, width: p.width };
        const chip = { left: 3, right: 3, top: p.foot + 9 };
        if (!id) {
          const tall = 1.8 * metre;
          return (
            <Pressable key={i} accessibilityRole="button" accessibilityLabel={t('games.group.invite')} disabled={!onInvite} onPress={onInvite} style={[styles.place, column]}>
              <Image source={require('../../../../assets/games/group/place.png')} style={[styles.shape, { width: tall * SHAPE, height: tall, left: (p.width - tall * SHAPE) / 2, top: p.chest + (1.28 - PODIUM.height) * metre - tall, tintColor: colors.onPhoto }]} />
              <View style={[styles.plus, { left: p.width / 2 - 22, top: p.chest - 16 }]}><Icon name="plus" size={22} color={colors.onPhoto} /></View>
              <View style={[styles.chip, chip, onInvite && styles.invite]}>
                {onInvite && p.width > 80 ? <Icon name="plus" size={13} color={colors.onPhoto} /> : null}
                <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.name}>{onInvite ? t('games.group.inviteShort') : t('games.group.empty')}</Text>
              </View>
            </Pressable>
          );
        }
        const leads = !crew || id === crew.leaderId;
        const name = id === me ? t('games.results.you') : personName(m?.user ?? null);
        const sign: IconName | null = m?.at === 'game' ? 'gamepad' : m?.at === 'venue' ? 'cube-outline' : leads ? 'star' : m?.ready ? 'check' : null;
        const where = m?.at === 'game' ? t('games.group.inGame') : m?.at === 'venue' ? t('games.group.inVenue') : null;
        const says = [name, leads ? t('games.group.leader') : m?.ready ? t('games.group.ready') : t('games.group.notReady'), where, speaking?.includes(id) ? t('voice.chat.talking') : null, getEmote(talk?.dances[id]?.id ?? '')?.label].filter(Boolean).join(', ');
        const said = talk?.bubbles[id]?.text ?? (m?.wish && m.wish !== crew?.gameId && !still ? t('games.group.wants', { game: gameName(m.wish) }) : null);
        const reaction = talk?.reactions[id]?.id;
        return (
          <View key={i} style={[styles.place, column]} pointerEvents="box-none">
            <Pressable accessibilityRole={onPerson && m ? 'button' : undefined} accessibilityLabel={says} disabled={!onPerson || !m} onPress={() => m && onPerson?.(m)} style={[styles.fill, { top: p.head }]} />
            <View pointerEvents="none" style={[styles.over, { left: i === 0 ? 4 : -14, right: i === PLACES - 1 ? 4 : -14, bottom: height - p.head + 2 }]}>
              {reaction ? <View style={styles.reaction}><ReactionArt id={reaction} size={36} /></View> : null}
              {said ? <View style={styles.bubble}><Text variant="caption" numberOfLines={2} style={styles.bubbleText}>{said}</Text></View> : null}
            </View>
            <View pointerEvents="none" style={[styles.chip, chip]}>
              {speaking?.includes(id) ? <Icon name="volume-high-outline" size={14} color={colors.onPhotoAccent} /> : sign ? <Icon name={sign} size={13} color={colors.onPhotoAccent} /> : null}
              <Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.name}>{where ?? name}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
