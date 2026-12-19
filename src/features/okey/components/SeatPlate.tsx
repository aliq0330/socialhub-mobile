import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useT } from '@/core/i18n';
import { Avatar, Icon, Text } from '@/shared/components';

import type { SeatInfo } from '../room/protocol.ts';
import { TABLE_ART } from './art.ts';

interface Props {
  seat: SeatInfo | undefined;
  score: number;
  tiles: number | null;
  active: boolean;
  /** 0..1 of the turn clock left (null = no clock). */
  clock: number | null;
  opened: boolean;
  /** Same colour as the owner's melds on the table. */
  tint: string;
  width: number;
  height: number;
  compact: boolean;
  bubble: string | null;
  onPress: () => void;
}

/** Name plate of one seat: avatar, name, score, tiles in hand, and what the seat is doing (computer, away, taken over). */
function SeatPlateBase({ seat, score, tiles, active, clock, opened, tint, width, height, compact, bubble, onPress }: Props) {
  const t = useT();
  const name = seat?.name ?? t('okey.table.emptySeat');
  const bot = seat?.controller === 'bot';
  const presenceLabel = seat?.presence === 'offline' ? t('okey.seat.offline') : seat?.presence === 'away' ? t('okey.seat.away') : null;
  const sub = bot ? (seat?.isBot ? t('okey.seat.bot') : t('okey.seat.botTakeover')) : presenceLabel;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${t('okey.seat.score', { score })}`}
      onPress={onPress}
      style={[styles.plate, { width, height, borderColor: active ? TABLE_ART.turn : TABLE_ART.plateEdge, backgroundColor: TABLE_ART.plate }, active && styles.active]}
    >
      <View style={[styles.tint, { backgroundColor: tint }]} />
      {clock !== null && active && compact ? (
        // vertical plates fill with green from the bottom while the player's minute runs down
        <View pointerEvents="none" style={[styles.fill, { height: `${Math.round(Math.max(0, Math.min(1, clock)) * 100)}%`, backgroundColor: clock < 0.25 ? 'rgba(240,96,90,0.45)' : 'rgba(70,179,100,0.5)' }]} />
      ) : null}
      {compact ? (
        <View style={styles.colCompact}>
          <Avatar name={name} size={22} uri={seat?.avatar ?? null} online={seat?.presence === 'online' && !bot} />
          <View style={styles.rotBox}>
            <View style={[styles.rotInner, { width: Math.max(30, height - 56) }]}>
              <Text variant="caption" numberOfLines={1} style={[styles.name, styles.center]}>{name}</Text>
            </View>
          </View>
          <View style={styles.marks}>
            {bot ? <Icon name="hardware-chip-outline" size={11} color={TABLE_ART.text} /> : null}
            {opened ? <Icon name="checkmark-circle" size={11} color={TABLE_ART.turn} /> : null}
            <Text variant="caption" numberOfLines={1} style={styles.sub}>{score}{tiles !== null ? ` · ${tiles}` : ''}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <Avatar name={name} size={28} uri={seat?.avatar ?? null} online={seat?.presence === 'online' && !bot} />
          <View style={styles.texts}>
            <Text variant="caption" numberOfLines={1} style={styles.name}>{name}</Text>
            <Text variant="caption" numberOfLines={1} style={styles.sub}>
              {sub ? `${sub} · ` : ''}{t('okey.seat.score', { score })}{tiles !== null ? ` · ${tiles}` : ''}
            </Text>
          </View>
          {bot ? <Icon name="hardware-chip-outline" size={14} color={TABLE_ART.text} /> : null}
          {opened ? <Icon name="checkmark-circle" size={14} color={TABLE_ART.turn} /> : null}
        </View>
      )}
      {clock !== null && active && !compact ? (
        <View style={styles.clockTrack}><View style={[styles.clockFill, { width: `${Math.round(Math.max(0, Math.min(1, clock)) * 100)}%`, backgroundColor: clock < 0.25 ? TABLE_ART.hurry : TABLE_ART.turn }]} /></View>
      ) : null}
      {bubble ? <View style={styles.bubble}><Text variant="caption" numberOfLines={2} style={styles.bubbleText}>{bubble}</Text></View> : null}
    </Pressable>
  );
}
export const SeatPlate = memo(SeatPlateBase);

const styles = StyleSheet.create({
  plate: { borderRadius: 12, borderWidth: 1.5, padding: 3, justifyContent: 'center', overflow: 'visible' },
  active: { shadowColor: '#FFD54A', shadowOpacity: 0.8, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
  tint: { position: 'absolute', left: 0, top: 6, bottom: 6, width: 3, borderRadius: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4 },
  colCompact: { alignItems: 'center', gap: 2, width: '100%', flex: 1, justifyContent: 'space-between' },
  rotBox: { flex: 1, width: 16, alignItems: 'center', justifyContent: 'center' },
  rotInner: { height: 16, justifyContent: 'center', transform: [{ rotate: '-90deg' }] },
  marks: { flexDirection: 'row', gap: 2, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 10 },
  center: { textAlign: 'center', alignSelf: 'stretch' },
  texts: { flexShrink: 1, minWidth: 0 },
  name: { color: TABLE_ART.text, fontWeight: '700' },
  sub: { color: TABLE_ART.textDim, fontSize: 11, lineHeight: 14 },
  clockTrack: { position: 'absolute', left: 6, right: 6, bottom: 2, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.15)' },
  clockFill: { height: 3, borderRadius: 2 },
  bubble: { position: 'absolute', top: -22, alignSelf: 'center', maxWidth: 160, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: TABLE_ART.text },
  bubbleText: { color: TABLE_ART.bg, fontWeight: '600' },
});
