import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Button, Icon, Text } from '@/shared/components';

import { ROOM_IDS } from '../engine/ship';
import { SAY, TALK, talkWord, type Said, type Talk } from '../engine/sim';
import { SEAT_COLORS } from '../skins';

import type { MEETING, StarshipHud } from './hud';

const createStyles = (t: Theme) => ({
  root: { flex: 1, gap: 8, padding: 10, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: 2, borderBottomWidth: 0, borderColor: t.colors.borderStrong, backgroundColor: withAlpha(t.colors.background, 0.95) },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 },
  grid: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6 },
  who: { flexBasis: '47%' as const, flexGrow: 1, minHeight: 44, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10, borderWidth: 2, backgroundColor: t.colors.surfaceRaised },
  dot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center' as const, justifyContent: 'center' as const },
  small: { width: 11, height: 11, borderRadius: 6 },
  said: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 7, alignSelf: 'flex-start' as const, maxWidth: '100%' as const, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, borderBottomLeftRadius: 3, backgroundColor: t.colors.surfaceRaised },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6 },
  chip: { minHeight: 38, paddingHorizontal: 12, borderRadius: 19, borderWidth: 1.5, borderColor: t.colors.borderStrong, justifyContent: 'center' as const, backgroundColor: t.colors.surface },
  row: { flexDirection: 'row' as const, gap: 8, alignItems: 'center' as const },
});

/** What each sentence needs besides who says it. */
const NEEDS: Readonly<Record<Talk, readonly ('seat' | 'room')[]>> = { suspect: ['seat'], trust: ['seat'], was: ['room'], saw: ['seat', 'room'], together: ['seat'], unsure: [], skip: [], traitorSeen: ['seat'] };
const ORDER: readonly Talk[] = ['suspect', 'traitorSeen', 'saw', 'was', 'together', 'trust', 'unsure', 'skip'];

export function useSentence() {
  const t = useT();
  return (s: Said, name: (n: number) => string, me: number): string => {
    const kind = TALK[s[2]] ?? 'unsure';
    const need = NEEDS[kind];
    const you = need.includes('seat') && s[3] === me;
    return t(you ? `arcade.starship.saidYou.${kind as 'suspect'}` : `arcade.starship.said.${kind}`, { name: need.includes('seat') ? name(s[3]) : '', room: need.includes('room') ? t(`arcade.starship.in.${ROOM_IDS[s[4]] ?? 'hall'}`) : '' });
  };
}

/** A ring that empties, with the seconds in its middle. */
function Seconds({ left }: { left: number }) {
  const t = useT();
  const { colors } = useTheme();
  const [whole] = useState(Math.max(1, left));
  const c = left <= 5 ? colors.danger : colors.primary;
  return (
    <View style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityRole="timer" accessibilityLabel={t('arcade.starship.seconds', { count: left })}>
      <Svg width={48} height={48} style={{ position: 'absolute' }}><Circle cx={24} cy={24} r={20} stroke={colors.surfaceRaised} strokeWidth={5} fill="none" /><Circle cx={24} cy={24} r={20} stroke={c} strokeWidth={5} fill="none" strokeLinecap="round" strokeDasharray={`${Math.min(1, left / whole) * 125.7} 200`} transform="rotate(-90 24 24)" /></Svg>
      <Text variant="bodyStrong" style={{ color: c, fontVariant: ['tabular-nums'] }}>{left}</Text>
    </View>
  );
}

/** Around the table: who called and why, what everybody says, and the vote. Those who were caught watch and stay silent. */
export function Meeting({ g, name, bottom, big, onSay, onChat }: { g: Pick<StarshipHud, (typeof MEETING)[number]>; name(n: number): string; bottom: number; big: boolean; onSay(word: number): void; onChat?: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const sentence = useSentence();
  const [talk, setTalk] = useState<Talk | null>(null);
  const [seat, setSeat] = useState<number | null>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const lines = g.said.length;
  useEffect(() => { const id = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60); return () => clearTimeout(id); }, [lines]);
  const alive = g.out === 0 && g.me >= 0;
  const voting = g.ph === 'vote';
  const open = alive && voting && g.vote === -2;
  const counted = g.ph === 'count' && g.votes !== null;
  const say = (kind: Talk, who = 0, room = 0) => { onSay(talkWord(kind, who, room)); setTalk(null); setSeat(null); };
  const start = (kind: Talk) => { if (NEEDS[kind].length === 0) say(kind); else { setTalk(kind); setSeat(null); } };
  const wantsSeat = talk !== null && NEEDS[talk].includes('seat') && seat === null;
  const wantsRoom = talk !== null && !wantsSeat && NEEDS[talk].includes('room');
  const touch = (i: number) => {
    if (wantsSeat && talk) { if (NEEDS[talk].includes('room')) setSeat(i); else say(talk, i); return; }
    if (open) setChoice(choice === i ? null : i);
  };
  const m = g.meet;
  const why = !m ? '' : m.found >= 0
    ? m.by === g.me ? t('arcade.starship.foundYou', { name: name(m.found), room: m.room >= 0 ? t(`arcade.starship.in.${ROOM_IDS[m.room]!}`) : '' }) : t(m.found === g.me ? 'arcade.starship.foundMe' : 'arcade.starship.foundLine', { by: name(m.by), name: name(m.found), room: m.room >= 0 ? t(`arcade.starship.in.${ROOM_IDS[m.room]!}`) : '' })
    : m.by === g.me ? t('arcade.starship.alarmYou') : t('arcade.starship.alarmLine', { by: name(m.by) });
  const out = g.leaves;
  const top = counted ? (out >= 0 ? (out === g.me ? t('arcade.starship.leavesYou') : t('arcade.starship.leaves', { name: name(out) })) : t('arcade.starship.nobody')) : t(voting ? 'arcade.starship.voting' : 'arcade.starship.talking');
  const n = g.outs.length;
  return (
    <View style={[styles.root, { paddingBottom: bottom }]}>
      <View style={styles.head}>
        <View style={{ flex: 1, minWidth: 0 }} accessibilityLiveRegion="polite">
          <Text variant="heading" numberOfLines={2} style={{ color: counted ? colors.warning : colors.text }}>{top}</Text>
          <Text variant="caption" tone="secondary" numberOfLines={2} style={big ? { fontSize: 15, lineHeight: 19 } : null}>{why}</Text>
        </View>
        {onChat && alive ? <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.starship.chat')} onPress={onChat} style={[styles.chip, { width: 44, height: 44, paddingHorizontal: 0, alignItems: 'center' }]}><Icon name="chatbubble-ellipses" size={20} color={colors.primaryInk} /></Pressable> : null}
        {counted ? null : <Seconds key={g.ph} left={g.t} />}
      </View>

      <View style={styles.grid}>
        {g.outs.map((o, i) => {
          const on = o === 0;
          const pick = (wantsSeat && on && i !== g.me) || (open && on);
          const mark = choice === i && open;
          const voted = (g.voted & (1 << i)) !== 0;
          const mate = g.mates.includes(i) || (g.role === 1 && i === g.me);
          const by = counted ? g.votes!.flatMap((v, j) => (v === i ? [j] : [])) : [];
          return (
            <Pressable key={i} disabled={!pick} accessibilityRole="button" accessibilityState={{ disabled: !pick, selected: mark }} accessibilityLabel={`${name(i)}${on ? '' : `, ${t(o === 1 ? 'arcade.starship.frozen' : 'arcade.starship.gone')}`}${voted && !counted ? `, ${t('arcade.starship.voted')}` : ''}${counted ? `, ${t('arcade.starship.votes', { count: by.length })}` : ''}`} onPress={() => touch(i)}
              style={({ pressed }) => [styles.who, { opacity: on ? 1 : 0.5, borderColor: mark ? colors.danger : counted && out === i ? colors.warning : pick ? withAlpha(SEAT_COLORS[i % 8]!, 0.8) : 'transparent', backgroundColor: mark ? withAlpha(colors.danger, 0.3) : pressed ? colors.surface : colors.surfaceRaised }]}>
              <View style={[styles.dot, { backgroundColor: SEAT_COLORS[i % 8] }]}>{on ? null : <Icon name={o === 1 ? 'snow' : 'rocket'} size={12} color={colors.background} />}</View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="bodyStrong" numberOfLines={1} style={[{ fontSize: big ? 16 : 14, lineHeight: 18 }]}>{name(i)}</Text>
                {by.length > 0 ? <View style={[styles.row, { gap: 3, marginTop: 1 }]}>{by.map((j) => <View key={j} style={[styles.small, { backgroundColor: SEAT_COLORS[j % 8] }]} />)}</View> : null}
              </View>
              {mate ? <Icon name="snow" size={15} color={colors.danger} /> : null}
              {voted && !counted ? <Icon name="checkmark-circle" size={18} color={colors.success} /> : null}
            </Pressable>
          );
        })}
      </View>

      {open && !talk ? (
        <View style={styles.row}>
          <View style={{ flex: 1.25 }}><Button label={choice === null ? t('arcade.starship.pick') : choice === g.me ? t('arcade.starship.sendMe') : t('arcade.starship.send', { name: name(choice) })} disabled={choice === null} onPress={() => { if (choice !== null) onSay(SAY.vote + choice); }} /></View>
          <View style={{ flex: 1 }}><Button label={t('arcade.starship.skipVote')} variant="secondary" onPress={() => onSay(SAY.skip)} /></View>
        </View>
      ) : null}
      {counted && g.votes ? <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{t('arcade.starship.skipped', { count: g.tally[n] ?? 0 })}</Text> : null}

      <ScrollView ref={scroll} style={{ flex: 1, minHeight: 40 }} contentContainerStyle={{ gap: 5 }} accessibilityLiveRegion="polite">
        {g.said.length === 0 ? <Text variant="caption" tone="secondary" style={{ textAlign: 'center', paddingTop: 6 }}>{t(alive ? 'arcade.starship.talkFirst' : 'arcade.starship.ghostTalk')}</Text> : null}
        {g.said.map((s, i) => (
          <View key={`${s[0]}-${s[1]}-${i}`} style={styles.said}>
            <View style={[styles.small, { backgroundColor: SEAT_COLORS[s[1] % 8] }]} />
            <Text variant="caption" style={[{ flexShrink: 1 }, big ? { fontSize: 16, lineHeight: 20 } : { fontSize: 13.5, lineHeight: 17 }]}><Text variant="captionStrong" style={{ color: SEAT_COLORS[s[1] % 8] }}>{`${name(s[1])}  `}</Text>{sentence(s, name, g.me)}</Text>
          </View>
        ))}
      </ScrollView>

      {alive && !counted ? (
        talk ? (
          <View style={{ gap: 6 }}>
            <View style={styles.row}>
              <Text variant="captionStrong" style={{ flex: 1, color: colors.primaryInk }}>{t(wantsSeat ? 'arcade.starship.askWho' : 'arcade.starship.askWhere')}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.starship.back')} onPress={() => { setTalk(null); setSeat(null); }} style={styles.chip}><Text variant="captionStrong">{t('arcade.starship.back')}</Text></Pressable>
            </View>
            {wantsRoom ? <View style={styles.chips}>{ROOM_IDS.map((r, i) => <Pressable key={r} accessibilityRole="button" onPress={() => say(talk, seat ?? 0, i)} style={({ pressed }) => [styles.chip, pressed && { backgroundColor: colors.primary }]}><Text variant="captionStrong">{t(`arcade.starship.place.${r}`)}</Text></Pressable>)}</View> : null}
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}>
            {ORDER.map((k) => <Pressable key={k} accessibilityRole="button" onPress={() => start(k)} style={({ pressed }) => [styles.chip, pressed && { backgroundColor: withAlpha(colors.primary, 0.4) }]}><Text variant="captionStrong">{t(`arcade.starship.talk.${k}`)}</Text></Pressable>)}
          </ScrollView>
        )
      ) : null}
    </View>
  );
}
