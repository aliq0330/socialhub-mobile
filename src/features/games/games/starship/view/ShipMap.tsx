import { useEffect, useReducer, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { useT, type TKey } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import { PLACE_IDS, worldAt } from '../engine/places';
import type { RoomId } from '../engine/world';
import { SAY, spotOf } from '../engine/sim';

import type { SHIP_MAP, StarshipHud } from './hud';
import type { Live } from './Jobs';

/** What lies around the rooms: the hull of the ship, snow, the two hulls of the submarine. */
const AROUND: Readonly<Record<(typeof PLACE_IDS)[number], string>> = {
  ship: 'M36.6 12 L35.8 5.6 L32.6 0.6 L24.6 -0.4 L13.4 -0.4 L3.4 1.2 L0.4 6 L-0.4 8 L-0.4 16 L0.4 18 L3.4 22.4 L13.4 23.4 L24.6 23.4 L32.6 23 L35.8 18.4 Z',
  polar: 'M2 1 Q18 -2 34 1 Q37 12 35.6 21 Q18 25 2.4 23 Q-1 12 2 1 Z',
  submarine: 'M4 0.2 L31 0.2 Q36.6 0.6 36.6 5 Q36.6 9.4 31 9.6 L4 9.6 Q-0.2 9 -0.2 5 Q-0.2 0.8 4 0.2 Z M4 13.4 L31 13.4 Q36.6 13.8 36.6 18 Q36.6 22.6 31 23.2 L4 23 Q-0.2 22 -0.2 18 Q-0.2 14 4 13.4 Z M2.6 9 H5.4 V14 H2.6 Z M8.6 9 H11.4 V14 H8.6 Z M11.6 9 H20.4 V14 H11.6 Z M20.6 9 H26.4 V14 H20.6 Z M26.6 9 H29.4 V14 H26.6 Z M31.6 9 H34.4 V14 H31.6 Z',
};

const createStyles = (t: Theme) => ({
  card: { borderRadius: 14, borderWidth: 2, borderColor: t.colors.borderStrong, backgroundColor: withAlpha(t.colors.background, 0.96), overflow: 'hidden' as const },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingLeft: 14, paddingRight: 6, paddingVertical: 4, backgroundColor: t.colors.surfaceRaised },
  close: { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const },
  room: { position: 'absolute' as const, alignItems: 'center' as const, justifyContent: 'center' as const },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 7, padding: 10 },
  act: { flexGrow: 1, flexBasis: '30%' as const, minHeight: 56, borderRadius: 10, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 3, paddingHorizontal: 4, borderWidth: 1.5, borderColor: t.colors.danger, backgroundColor: withAlpha(t.colors.danger, 0.16) },
  note: { textAlign: 'center' as const, paddingHorizontal: 12, paddingBottom: 10 },
});

/** The plan of the ship. Everybody sees where they are and what is left to do; a traitor breaks things from here; at the monitor it shows how many people are where. */
export function ShipMap({ g, live, width, crowd, onSay, onClose }: { g: Pick<StarshipHud, (typeof SHIP_MAP)[number]>; live: Live; width: number; /** People by room: the monitor of the watch room. */ crowd?: number[] | null; onSay(word: number): void; onClose(): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [, beat] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const id = setInterval(beat, 160); return () => clearInterval(id); }, []);
  const w = worldAt(g.map);
  const id = PLACE_IDS[g.map] ?? 'ship';
  // the cry of another room: first the trick, then the room
  const [cry, setCry] = useState(false);
  const k = width / w.w;
  const h = w.h * k;
  const own = live.current?.own;
  const traitor = g.role === 1 && g.out === 0 && !crowd;
  const ready = traitor && g.sab >= 8 && g.melt === 0 && g.dark === 0;
  const acts: readonly { word: number; icon: IconName; say: TKey }[] = [
    { word: SAY.lights, icon: 'bulb', say: 'arcade.starship.break.lights' }, { word: SAY.melt, icon: id === 'submarine' ? 'water' : id === 'polar' ? 'flame' : 'nuclear', say: `arcade.starship.at.${id}.breakMelt` },
    { word: SAY.drift, icon: id === 'ship' ? 'planet' : id === 'polar' ? 'snow' : 'boat', say: `arcade.starship.at.${id}.breakDrift` },
    { word: SAY.fake, icon: 'megaphone', say: 'arcade.starship.break.fake' }, { word: SAY.mimic, icon: 'volume-high', say: 'arcade.starship.break.mimic' }, { word: SAY.blink, icon: 'eye-off', say: 'arcade.starship.break.blink' },
  ];
  const aim = (n: number) => (!ready ? 0 : cry ? SAY.mimic + n : w.doorsOf(n) ? SAY.doors + n : 0);
  return (
    <View style={[styles.card, { width: width + 4 }]} accessibilityViewIsModal>
      <View style={styles.head}>
        <Icon name={crowd ? 'videocam' : traitor ? 'skull' : 'map'} size={20} color={traitor ? colors.danger : colors.primaryInk} />
        <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1 }}>{t(crowd ? 'arcade.starship.job.monitor' : traitor ? 'arcade.starship.sabotage' : 'arcade.starship.map')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.starship.closePanel')} onPress={onClose} style={styles.close}><Icon name="close" size={22} color={colors.text} /></Pressable>
      </View>
      <View style={{ width, height: h + 16, paddingTop: 8 }}>
        <Svg width={width} height={h} viewBox={`0 0 ${w.w} ${w.h}`}>
          <Path d={AROUND[id]} fill={id === 'polar' ? withAlpha(colors.info, 0.2) : colors.surfaceRaised} />
          {w.rooms.map((r, i) => <Rect key={i} x={r.x0 + 0.06} y={r.z0 + 0.06} width={r.x1 - r.x0 - 0.12} height={r.z1 - r.z0 - 0.12} fill={r.id === w.open ? withAlpha(colors.info, 0.3) : r.id === 'tunnel' && g.flood > 0 && w.inFlood(g.flood, r.x0 + 0.5, r.z0 + 0.5) ? withAlpha(colors.info, g.wet ? 0.9 : 0.5) : w.halls.includes(r.id) ? colors.surface : w.ids.indexOf(r.id) === g.room ? withAlpha(colors.primary, 0.34) : colors.background} stroke={w.halls.includes(r.id) ? 'none' : colors.borderStrong} strokeWidth={0.14} />)}
          {w.doors.map((d, i) => { const shut = (g.shut & (1 << i)) !== 0; const c = shut ? colors.danger : colors.surface; return d.across ? <Rect key={i} x={d.from} y={d.at - 0.2} width={d.to - d.from} height={0.4} fill={c} /> : <Rect key={i} x={d.at - 0.2} y={d.from} width={0.4} height={d.to - d.from} fill={c} />; })}
          {traitor || g.skill === 1 ? w.vents.map((v, i) => <Rect key={i} x={v.x - 0.45} y={v.z - 0.45} width={0.9} height={0.9} fill="none" stroke={g.sealed & (1 << i) ? colors.textMuted : colors.danger} strokeWidth={g.sealed & (1 << i) ? 0.45 : 0.2} />) : null}
          {!crowd ? g.jobs.filter((j) => !j.done).map((j) => { const s = spotOf(w, j.at)!; return <G key={j.at}><Circle cx={s.x} cy={s.z} r={0.8} fill={colors.warning} stroke={colors.background} strokeWidth={0.2} /><Path d={`M${s.x} ${s.z - 0.45} L${s.x} ${s.z + 0.1} M${s.x} ${s.z + 0.36} L${s.x} ${s.z + 0.42}`} stroke={colors.background} strokeWidth={0.26} strokeLinecap="round" /></G>; }) : null}
          {(g.melt > 0 ? w.valves : g.dark > 0 ? [w.light] : []).map((s, i) => <Circle key={i} cx={s.x + 0.3} cy={s.z} r={1.1} fill={colors.danger} stroke={colors.text} strokeWidth={0.2} />)}
          {own && !crowd ? <G transform={`translate(${own.x} ${own.z}) rotate(${180 - (own.r * 180) / Math.PI})`}><Path d="M0 -1.15 L0.8 0.85 L0 0.4 L-0.8 0.85 Z" fill={colors.success} stroke={colors.background} strokeWidth={0.2} /></G> : null}
        </Svg>
        {w.rooms.filter((r) => !w.halls.includes(r.id)).map((r) => {
          const id: RoomId = r.id;
          const n = w.ids.indexOf(r.id);
          const box = { left: r.x0 * k, top: r.z0 * k + 8, width: (r.x1 - r.x0) * k, height: (r.z1 - r.z0) * k };
          const people = crowd ? (crowd[n] ?? 0) : 0;
          const words = <><Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontSize: 10, lineHeight: 13, color: colors.text }}>{t(`arcade.starship.place.${id}`)}</Text>
            {crowd ? <Text variant="heading" style={{ color: people ? colors.warning : colors.textMuted }}>{people}</Text> : aim(n) ? <Icon name={cry ? 'volume-high' : 'lock-closed'} size={13} color={colors.danger} /> : null}</>;
          return aim(n)
            ? <Pressable key={id} accessibilityRole="button" accessibilityLabel={t(cry ? 'arcade.starship.cryRoom' : 'arcade.starship.lockRoom', { room: t(`arcade.starship.place.${id}`) })} onPress={() => onSay(aim(n))} style={({ pressed }) => [styles.room, box, pressed && { backgroundColor: withAlpha(colors.danger, 0.4) }]}>{words}</Pressable>
            : <View key={id} style={[styles.room, box]} accessible accessibilityLabel={crowd ? `${t(`arcade.starship.place.${id}`)}: ${people}` : t(`arcade.starship.place.${id}`)}>{words}</View>;
        })}
      </View>
      {traitor ? (
        <>
          <View style={styles.row}>
            {acts.map((a) => (
              <Pressable key={a.word} accessibilityRole="button" accessibilityLabel={t(a.say)} accessibilityState={{ disabled: !ready, selected: a.word === SAY.mimic && cry }} disabled={!ready} onPress={() => { if (a.word === SAY.mimic) setCry(!cry); else onSay(a.word); }} style={({ pressed }) => [styles.act, a.word === SAY.mimic && cry && { backgroundColor: withAlpha(colors.danger, 0.45) }, { opacity: ready ? (pressed ? 0.7 : 1) : 0.45 }]}>
                <Icon name={a.icon} size={22} color={colors.danger} /><Text variant="captionStrong" numberOfLines={2} style={{ textAlign: 'center', fontSize: 12, lineHeight: 15 }}>{t(a.say)}</Text>
              </Pressable>
            ))}
          </View>
          <Text variant="caption" tone="secondary" style={styles.note}>{ready ? t(cry ? 'arcade.starship.cryHint' : 'arcade.starship.lockHint') : g.sabLeft > 0 ? t('arcade.starship.wait', { count: g.sabLeft }) : t('arcade.starship.waitRepair')}</Text>
        </>
      ) : <Text variant="caption" tone="secondary" style={styles.note}>{t(crowd ? 'arcade.starship.how.monitor' : 'arcade.starship.mapHint')}</Text>}
    </View>
  );
}
