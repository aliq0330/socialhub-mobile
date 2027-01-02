import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Icon, Spinner, Text } from '@/shared/components';

import { ME } from './call';
import { useVoice, type Voice } from './useVoice';
import { useStandsAside } from './aside';
import { giveKnob, useHasHome } from './knob';
import { VoiceSheet } from './VoiceSheet';

export interface VoiceFace { id: string; name: string; avatarUrl?: string | null }

const SIZE = 44;
const HEIGHT = SIZE * 2;
const EDGE = 6;
const PLACE_KEY = 'socialhub.voice.place';
/** Which side, and how far down (0-1). A third down on the left it is over no joystick and no button; whoever minds moves it. */
interface Place { right: boolean; y: number }
const START: Place = { right: false, y: 0.31 };
/** In a 3D waiting room the lines of the chat are there: it begins between them and the joystick. */
const START_LOW: Place = { right: false, y: 0.45 };
/** A sentence of the game about talking stays this long. */
const NOTE_MS = 3500;
const MOST_NAMES = 3;

const createStyles = (t: Theme) => ({
  // on its way in it lies left of the screen: cut off, or a browser makes the page wider
  layer: { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' as const },
  dock: { position: 'absolute' as const, top: 0, left: 0, width: SIZE, height: HEIGHT, borderRadius: SIZE / 2, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border, opacity: 0.92 },
  half: { width: SIZE - 2, height: SIZE - 1, borderRadius: SIZE / 2, alignItems: 'center' as const, justifyContent: 'center' as const },
  on: { backgroundColor: t.colors.primary },
  held: { backgroundColor: t.colors.warning },
  talking: { borderWidth: 3, borderColor: t.colors.success },
  count: { position: 'absolute' as const, right: 3, bottom: 3, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  number: { fontSize: 11, lineHeight: 14, color: t.colors.onPrimary },
  words: { position: 'absolute' as const, top: 4, width: 190, gap: 4 },
  word: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 5, maxWidth: 190, borderRadius: 13, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.border },
});

/**
 * The voice chat over a room and its game (docs/VOICE.md §6): one small handle that lies at the edge and can be dragged anywhere along it. Above: my
 * microphone, closed until I tap it. Below: the people. Next to it the names of those who are talking, and a sentence when the rules of the game change
 * who hears me.
 */
export function VoiceDock({ roomId, me, here, faces, stamp, low = false }: { roomId: string; /** Begins lower (a waiting room); a place chosen by hand stays. */ low?: boolean; me: string; /** I belong to the room and it is open. */ here: boolean; faces: readonly VoiceFace[]; stamp: string }) {
  const available = useIsModuleAvailable('voice');
  const voice = useVoice({ kind: 'game', id: roomId, here: available && here, others: faces.some((f) => f.id !== me), stamp });
  return <VoiceDockView voice={voice} me={me} faces={faces} low={low} lend />;
}

/** The handle over a voice chat somebody else holds (the group's, for the whole app). `title` and `action` go into its sheet. */
export function VoiceDockView({ voice, me, faces, title, action, low = false, lend = false }: { /** A page may show the microphone in its own header instead (`useVoiceKnob`). */ lend?: boolean; voice: Voice; me: string; faces: readonly VoiceFace[]; title?: string; action?: { label: string; onPress(): void }; low?: boolean }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { state } = voice;
  const [sheet, setSheet] = useState(false);
  const aside = useStandsAside();
  const housed = useHasHome() && lend;

  // ---- where it lies
  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const [own, setPlace] = useState<Place | null>(null);
  const place = own ?? (low ? START_LOW : START);
  const room = useMemo(() => ({ left: inset.left + EDGE, right: width - inset.right - EDGE - SIZE, top: inset.top + EDGE, bottom: height - inset.bottom - EDGE - HEIGHT }), [inset, width, height]);
  const home = useMemo(() => ({ x: place.right ? room.right : room.left, y: room.top + (room.bottom - room.top) * place.y }), [place, room]);
  const [at] = useState(() => new Animated.ValueXY({ x: -200, y: 0 }));
  useEffect(() => {
    void AsyncStorage.getItem(PLACE_KEY).then((v) => { const p = v ? (JSON.parse(v) as Partial<Place>) : null; if (typeof p?.y === 'number') setPlace({ right: p.right === true, y: Math.min(1, Math.max(0, p.y)) }); }).catch(() => undefined);
  }, []);
  const shown = state !== null;
  useEffect(() => { if (shown) Animated.spring(at, { toValue: home, useNativeDriver: false, bounciness: 4 }).start(); }, [at, home, shown]);
  const pan = useMemo(() => {
    const drop = (_: unknown, g: { dx: number; dy: number }) => {
      const y = Math.min(room.bottom, Math.max(room.top, home.y + g.dy));
      const next = { right: home.x + g.dx + SIZE / 2 > width / 2, y: (y - room.top) / Math.max(1, room.bottom - room.top) };
      setPlace(next);
      void AsyncStorage.setItem(PLACE_KEY, JSON.stringify(next)).catch(() => undefined);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.hypot(g.dx, g.dy) > 8,
      onPanResponderMove: (_, g) => at.setValue({ x: home.x + g.dx, y: home.y + g.dy }),
      onPanResponderRelease: drop,
      onPanResponderTerminate: drop,
    });
  }, [at, home, room, width]);

  // ---- a sentence when something changes that I should know
  const problem = state?.problem ?? null;
  const talking = state !== null && state.mic !== 'off';
  const news = problem ? `p:${problem}` : talking ? `n:${state.restricted ? 'restricted' : (state.note ?? 'open')}` : '';
  const [note, setNote] = useState<string | null>(null);
  const said = useRef('');
  useEffect(() => {
    const before = said.current;
    said.current = news;
    // Being heard by everybody is worth a word only after a time when one was not.
    if (!news || (news === 'n:open' && (before === '' || before.startsWith('p:')))) return setNote(null);
    setNote(news);
    const id = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(id);
  }, [news]);

  const press = useRef({ tap: () => {}, people: () => setSheet(true) });
  const there = lend && state !== null && state.line !== 'elsewhere';
  const mic = !state || state.mic === 'off' ? 'off' : state.mic === 'opening' ? 'opening' : state.say ? 'on' : 'held';
  const opened = state?.people.filter((p) => p.mic).length ?? 0;
  const loud = (state?.speaking ?? []).map((u) => (u === ME ? me : u)).join();
  useEffect(() => {
    if (!there) return undefined;
    giveKnob({ mic, open: opened, speaking: loud ? loud.split(',') : [], tap: () => press.current.tap(), people: () => press.current.people() });
    return () => giveKnob(null);
  }, [there, mic, opened, loud]);

  if (!state || state.line === 'elsewhere') return null;
  const nameOf = (id: string) => faces.find((f) => f.id === id)?.name;
  const speaking = state.speaking.filter((u) => u !== ME).flatMap((u) => nameOf(u) ?? []);
  const words = note === null ? null
    : note.startsWith('p:') ? t(`voice.problem.${note.slice(2) as 'denied'}`)
      : note === 'n:open' ? t('voice.chat.everybodyHears') : note === 'n:restricted' ? t('voice.chat.restricted') : t(`voice.note.${note.slice(2) as 'silent'}`);
  const open = state.people.filter((p) => p.mic).length;
  const on = state.mic !== 'off';
  const held = on && !state.say;
  const ink = held ? colors.background : on ? colors.onPrimary : colors.text;
  const tap = () => {
    if (state.restricted) return setSheet(true);
    if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined);
    voice.setMic(!on);
  };
  press.current.tap = tap;
  return (
    <View style={[styles.layer, aside ? { opacity: 0 } : null]} pointerEvents={aside ? 'none' : 'box-none'}>
      {housed ? (words ? <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', top: inset.top + 56, alignSelf: 'center' }}><View style={styles.word}><Text variant="caption">{words}</Text></View></View> : null) : (
      <Animated.View style={[styles.dock, { transform: at.getTranslateTransform() }]} {...pan.panHandlers}>
        <Pressable accessibilityRole="switch" aria-checked={on} aria-busy={state.mic === 'opening'} accessibilityLabel={t('voice.chat.mic')} accessibilityHint={on ? t('voice.chat.closeMic') : t('voice.chat.openMic')} onPress={tap} style={[styles.half, state.mic === 'on' && styles.on, held && styles.held, state.speaking.includes(ME) && styles.talking]}>
          {state.mic === 'opening' || state.line === 'connecting' ? <Spinner size={20} /> : <Icon name={on ? 'mic' : 'mic-off-outline'} size={21} color={ink} />}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('voice.chat.people', { count: open })} onPress={() => setSheet(true)} style={styles.half}>
          <Icon name={state.deaf ? 'volume-mute-outline' : 'people-outline'} size={20} tone="secondary" />
          {open > 0 ? <View style={styles.count}><Text variant="caption" style={styles.number}>{open}</Text></View> : null}
        </Pressable>
        {words || speaking.length > 0 ? (
          <View pointerEvents="none" style={[styles.words, place.right ? { right: SIZE + 6, alignItems: 'flex-end' } : { left: SIZE + 6, alignItems: 'flex-start' }]} accessibilityLiveRegion="polite">
            {words ? <View style={styles.word}><Text variant="caption">{words}</Text></View> : null}
            {speaking.slice(0, MOST_NAMES).map((n, i) => (
              <View key={`${n}${i}`} style={styles.word}><Icon name="volume-high-outline" size={13} tone="success" /><Text variant="caption" numberOfLines={1}>{n}</Text></View>
            ))}
          </View>
        ) : null}
      </Animated.View>
      )}
      <VoiceSheet visible={sheet} onClose={() => setSheet(false)} voice={voice} state={state} faces={faces} me={me} title={title} action={action && { label: action.label, onPress: () => { setSheet(false); action.onPress(); } }} />
    </View>
  );
}
