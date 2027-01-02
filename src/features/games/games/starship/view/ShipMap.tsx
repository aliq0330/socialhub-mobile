import { useEffect, useReducer } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text, type IconName } from '@/shared/components';

import { DOORS, LIGHT_PANEL, ROOMS, ROOM_IDS, SHIP, VALVES, VENTS, doorsOf, type RoomId } from '../engine/ship';
import { SAY, spotOf } from '../engine/sim';

import type { SHIP_MAP, StarshipHud } from './hud';
import type { Live } from './Jobs';

const createStyles = (t: Theme) => ({
  card: { borderRadius: 14, borderWidth: 2, borderColor: t.colors.borderStrong, backgroundColor: withAlpha(t.colors.background, 0.96), overflow: 'hidden' as const },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingLeft: 14, paddingRight: 6, paddingVertical: 4, backgroundColor: t.colors.surfaceRaised },
  close: { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const },
  room: { position: 'absolute' as const, alignItems: 'center' as const, justifyContent: 'center' as const },
  row: { flexDirection: 'row' as const, gap: 8, padding: 10 },
  act: { flex: 1, minHeight: 62, borderRadius: 10, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 3, paddingHorizontal: 4, borderWidth: 1.5, borderColor: t.colors.danger, backgroundColor: withAlpha(t.colors.danger, 0.16) },
  note: { textAlign: 'center' as const, paddingHorizontal: 12, paddingBottom: 10 },
});

/** The plan of the ship. Everybody sees where they are and what is left to do; a traitor breaks things from here; at the monitor it shows how many people are where. */
export function ShipMap({ g, live, width, crowd, onSay, onClose }: { g: Pick<StarshipHud, (typeof SHIP_MAP)[number]>; live: Live; width: number; /** People by room: the monitor of the watch room. */ crowd?: number[] | null; onSay(word: number): void; onClose(): void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [, beat] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const id = setInterval(beat, 160); return () => clearInterval(id); }, []);
  const k = width / SHIP.w;
  const h = SHIP.h * k;
  const own = live.current?.own;
  const traitor = g.role === 1 && g.out === 0 && !crowd;
  const ready = traitor && g.sab >= 8 && g.melt === 0 && g.dark === 0;
  const acts: readonly { word: number; icon: IconName; key: 'lights' | 'melt' | 'drift' }[] = [{ word: SAY.lights, icon: 'bulb', key: 'lights' }, { word: SAY.melt, icon: 'nuclear', key: 'melt' }, { word: SAY.drift, icon: 'planet', key: 'drift' }];
  return (
    <View style={[styles.card, { width: width + 4 }]} accessibilityViewIsModal>
      <View style={styles.head}>
        <Icon name={crowd ? 'videocam' : traitor ? 'skull' : 'map'} size={20} color={traitor ? colors.danger : colors.primaryInk} />
        <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1 }}>{t(crowd ? 'arcade.starship.job.monitor' : traitor ? 'arcade.starship.sabotage' : 'arcade.starship.map')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('arcade.starship.closePanel')} onPress={onClose} style={styles.close}><Icon name="close" size={22} color={colors.text} /></Pressable>
      </View>
      <View style={{ width, height: h + 16, paddingTop: 8 }}>
        <Svg width={width} height={h} viewBox={`0 0 ${SHIP.w} ${SHIP.h}`}>
          <Path d="M36.6 12 L35.8 5.6 L32.6 0.6 L24.6 -0.4 L13.4 -0.4 L3.4 1.2 L0.4 6 L-0.4 8 L-0.4 16 L0.4 18 L3.4 22.4 L13.4 23.4 L24.6 23.4 L32.6 23 L35.8 18.4 Z" fill={colors.surfaceRaised} />
          {ROOMS.map((r, i) => <Rect key={i} x={r.x0 + 0.06} y={r.z0 + 0.06} width={r.x1 - r.x0 - 0.12} height={r.z1 - r.z0 - 0.12} fill={r.id === 'hall' ? colors.surface : ROOM_IDS.indexOf(r.id) === g.room ? withAlpha(colors.primary, 0.34) : colors.background} stroke={r.id === 'hall' ? 'none' : colors.borderStrong} strokeWidth={0.14} />)}
          {DOORS.map((d, i) => { const shut = (g.shut & (1 << i)) !== 0; const c = shut ? colors.danger : colors.surface; return d.across ? <Rect key={i} x={d.from} y={d.at - 0.2} width={d.to - d.from} height={0.4} fill={c} /> : <Rect key={i} x={d.at - 0.2} y={d.from} width={0.4} height={d.to - d.from} fill={c} />; })}
          {traitor ? VENTS.map((v, i) => <Rect key={i} x={v.x - 0.45} y={v.z - 0.45} width={0.9} height={0.9} fill="none" stroke={colors.danger} strokeWidth={0.2} />) : null}
          {!crowd ? g.jobs.filter((j) => !j.done).map((j) => { const s = spotOf(j.at)!; return <G key={j.at}><Circle cx={s.x} cy={s.z} r={0.8} fill={colors.warning} stroke={colors.background} strokeWidth={0.2} /><Path d={`M${s.x} ${s.z - 0.45} L${s.x} ${s.z + 0.1} M${s.x} ${s.z + 0.36} L${s.x} ${s.z + 0.42}`} stroke={colors.background} strokeWidth={0.26} strokeLinecap="round" /></G>; }) : null}
          {(g.melt > 0 ? VALVES : g.dark > 0 ? [LIGHT_PANEL] : []).map((s, i) => <Circle key={i} cx={s.x + 0.3} cy={s.z} r={1.1} fill={colors.danger} stroke={colors.text} strokeWidth={0.2} />)}
          {own && !crowd ? <G transform={`translate(${own.x} ${own.z}) rotate(${180 - (own.r * 180) / Math.PI})`}><Path d="M0 -1.15 L0.8 0.85 L0 0.4 L-0.8 0.85 Z" fill={colors.success} stroke={colors.background} strokeWidth={0.2} /></G> : null}
        </Svg>
        {ROOMS.filter((r) => r.id !== 'hall').map((r) => {
          const id = r.id as Exclude<RoomId, 'hall'>;
          const n = ROOM_IDS.indexOf(r.id);
          const box = { left: r.x0 * k, top: r.z0 * k + 8, width: (r.x1 - r.x0) * k, height: (r.z1 - r.z0) * k };
          const people = crowd ? (crowd[n] ?? 0) : 0;
          const words = <><Text variant="captionStrong" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontSize: 10, lineHeight: 13, color: colors.text }}>{t(`arcade.starship.place.${id}`)}</Text>
            {crowd ? <Text variant="heading" style={{ color: people ? colors.warning : colors.textMuted }}>{people}</Text> : ready && doorsOf(n) ? <Icon name="lock-closed" size={13} color={colors.danger} /> : null}</>;
          return ready && doorsOf(n)
            ? <Pressable key={id} accessibilityRole="button" accessibilityLabel={t('arcade.starship.lockRoom', { room: t(`arcade.starship.place.${id}`) })} onPress={() => onSay(SAY.doors + n)} style={({ pressed }) => [styles.room, box, pressed && { backgroundColor: withAlpha(colors.danger, 0.4) }]}>{words}</Pressable>
            : <View key={id} style={[styles.room, box]} accessible accessibilityLabel={crowd ? `${t(`arcade.starship.place.${id}`)}: ${people}` : t(`arcade.starship.place.${id}`)}>{words}</View>;
        })}
      </View>
      {traitor ? (
        <>
          <View style={styles.row}>
            {acts.map((a) => (
              <Pressable key={a.key} accessibilityRole="button" accessibilityLabel={t(`arcade.starship.break.${a.key}`)} accessibilityState={{ disabled: !ready }} disabled={!ready} onPress={() => onSay(a.word)} style={({ pressed }) => [styles.act, { opacity: ready ? (pressed ? 0.7 : 1) : 0.45 }]}>
                <Icon name={a.icon} size={22} color={colors.danger} /><Text variant="captionStrong" numberOfLines={2} style={{ textAlign: 'center', fontSize: 12, lineHeight: 15 }}>{t(`arcade.starship.break.${a.key}`)}</Text>
              </Pressable>
            ))}
          </View>
          <Text variant="caption" tone="secondary" style={styles.note}>{ready ? t('arcade.starship.lockHint') : g.sabLeft > 0 ? t('arcade.starship.wait', { count: g.sabLeft }) : t('arcade.starship.waitRepair')}</Text>
        </>
      ) : <Text variant="caption" tone="secondary" style={styles.note}>{t(crowd ? 'arcade.starship.how.monitor' : 'arcade.starship.mapHint')}</Text>}
    </View>
  );
}
