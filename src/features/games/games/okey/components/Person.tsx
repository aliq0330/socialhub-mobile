import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useT } from '@/core/i18n';
import { Avatar, Icon, Text } from '@/shared/components';

import type { TableSeat } from '../client/table.ts';
import type { Person as Place } from '../client/tableLayout.ts';
import { TABLE_ART } from './art.ts';
import { TurnRing } from './TurnRing.tsx';

interface Props {
  seat: TableSeat | undefined;
  place: Place;
  score: number;
  /** Tiles in hand; null for me. */
  tiles: number | null;
  active: boolean;
  /** 0..1 of the turn clock left (null = no clock). */
  clock: number | null;
  opened: boolean;
  /** Same colour as the owner's groups on the table; null where nothing is laid (classic). */
  tint: string | null;
  bubble: string | null;
  /** Which way the speech bubble opens. */
  side: 'left' | 'right' | 'below';
  onPress: () => void;
}

/** One player at the table, always there: the round picture with the turn clock around it, how many tiles they hold, and the plate with name and score. */
function PersonBase({ seat, place, score, tiles, active, clock, opened, tint, bubble, side, onPress }: Props) {
  const t = useT();
  const name = seat?.name ?? t('okey.table.emptySeat');
  const bot = seat?.computer === true;
  const { x, y, r, plate } = place;
  const box = r * 2 + 8;
  const points = t('okey.seat.score', { score });
  const label = [name, points, bot ? t(seat?.isBot ? 'okey.seat.bot' : 'okey.seat.botTakeover') : null].filter(Boolean).join(', ');
  // both lines and the owner's line fit into the plate, whatever its height
  const text = Math.max(7.5, Math.min(11.5, ((plate?.h ?? 24) - (tint ? 6 : 4)) / 2.5));
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={[styles.face, { left: x - r - 4, top: y - r - 4, width: box, height: box, borderRadius: box }, active && clock === null && styles.active]}>
        <View style={[styles.rim, { width: r * 2 + 4, height: r * 2 + 4, borderRadius: r + 2 }]}>
          <Avatar name={name} size={Math.round(r * 2 - 1)} uri={seat?.avatar ?? null} userId={seat?.userId ?? undefined} />
        </View>
        {clock !== null && active ? <TurnRing width={box} height={box} radius={box / 2} left={clock} stroke={3.5} inset={0} /> : null}
        {tiles !== null ? <View style={[styles.count, side === 'left' ? styles.countLeft : styles.countRight]}><Text variant="caption" maxFontSizeMultiplier={1} style={styles.countText}>{tiles}</Text></View> : null}
        {opened || bot ? <View style={[styles.mark, side === 'left' ? styles.markRight : styles.markLeft, !opened && styles.markBot]}><Icon name={opened ? 'checkmark' : 'hardware-chip-outline'} size={9} color={opened ? TABLE_ART.onGold : TABLE_ART.text} /></View> : null}
      </Pressable>
      {plate ? (
        <Pressable accessible={false} onPress={onPress} style={[styles.plate, tint !== null && styles.plateTint, { left: plate.x, top: plate.y, width: plate.w, height: plate.h }]}>
          {tint ? <View style={[styles.tint, { backgroundColor: tint }]} /> : null}
          <Text variant="caption" numberOfLines={1} maxFontSizeMultiplier={1} style={[styles.name, { fontSize: text + 0.5, lineHeight: Math.round(text * 1.3) }]}>{name}</Text>
          <Text variant="caption" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1} style={[styles.score, { fontSize: text - 1, lineHeight: Math.round(text * 1.25) }]}>{points}</Text>
        </Pressable>
      ) : null}
      {bubble ? (
        <View pointerEvents="none" style={[styles.bubble, side === 'below' ? { left: x - 80, width: 160, top: y + r + 8 } : side === 'right' ? { left: x + r + 8, top: y - 16 } : { left: x - r - 168, width: 160, top: y - 16 }]}>
          <Text variant="caption" numberOfLines={2} style={styles.bubbleText}>{bubble}</Text>
        </View>
      ) : null}
    </>
  );
}
export const Person = memo(PersonBase);

const styles = StyleSheet.create({
  face: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  active: { backgroundColor: TABLE_ART.turn },
  rim: { alignItems: 'center', justifyContent: 'center', backgroundColor: TABLE_ART.bgB, borderWidth: 1.5, borderColor: TABLE_ART.gold, overflow: 'hidden' },
  countLeft: { left: -3 },
  countRight: { right: -3 },
  count: { position: 'absolute', bottom: 2, minWidth: 18, height: 17, paddingHorizontal: 4, borderRadius: 9, backgroundColor: TABLE_ART.gold, alignItems: 'center', justifyContent: 'center' },
  countText: { color: TABLE_ART.onGold, fontSize: 10.5, lineHeight: 14, fontWeight: '800' },
  markLeft: { left: -1 },
  markRight: { right: -1 },
  mark: { position: 'absolute', bottom: 0, width: 15, height: 15, borderRadius: 8, backgroundColor: TABLE_ART.gold, borderWidth: 1, borderColor: TABLE_ART.bgB, alignItems: 'center', justifyContent: 'center' },
  markBot: { backgroundColor: TABLE_ART.bgB, borderColor: TABLE_ART.gold },
  plate: { position: 'absolute', borderRadius: 10, borderWidth: 1, borderColor: TABLE_ART.plateEdge, backgroundColor: TABLE_ART.plate, justifyContent: 'center', paddingHorizontal: 4, overflow: 'hidden' },
  plateTint: { paddingBottom: 3 },
  tint: { position: 'absolute', left: 8, right: 8, bottom: 0, height: 2.5, borderRadius: 2 },
  name: { color: TABLE_ART.text, fontWeight: '700', textAlign: 'center' },
  score: { color: TABLE_ART.textDim, textAlign: 'center' },
  bubble: { position: 'absolute', maxWidth: 160, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: TABLE_ART.text, zIndex: 20 },
  bubbleText: { color: TABLE_ART.bg, fontWeight: '600' },
});
