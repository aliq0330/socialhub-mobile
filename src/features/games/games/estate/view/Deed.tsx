import { Pressable, View } from 'react-native';

import { formatNumber, translateDynamic, useT } from '@/core/i18n';
import { useStyles, useTheme, withAlpha, type Theme } from '@/core/theme';
import { Icon, Text } from '@/shared/components';

import { TILES, TOP_LEVEL, baseRent, regionOf, sightRent } from '../engine/board';
import { rentOf, type View as Match } from '../engine/engine';

import { LevelIcon } from './LevelIcon';

export const tileName = (i: number): string => translateDynamic(`arcade.estate.tile.${TILES[i]!.id}`);
export function useMoney(): (v: number) => string {
  const t = useT();
  return (v) => t('arcade.estate.money', { value: formatNumber(v) });
}
/** Colours of the regions, as printed on the board (`tools/games/estate/board.py`). */
export const REGION_INKS: Readonly<Record<string, string>> = { southeast: '#C96A2B', east: '#7A5BC7', blacksea: '#1F8F5F', central: '#CF9A17', south: '#E2582F', aegean: '#1F8CC4', marmara: '#D13A5B', sight: '#B98A1E', other: '#3C4A63' };
export const groundInk = (i: number): string => REGION_INKS[regionOf(i) ?? (TILES[i]!.kind === 'sight' ? 'sight' : 'other')]!;

const createStyles = (t: Theme) => ({
  card: { width: 268, maxWidth: '92%' as const, borderRadius: 20, overflow: 'hidden' as const, backgroundColor: t.colors.surface, borderWidth: 2, borderColor: withAlpha(t.colors.text, 0.18) },
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, paddingLeft: 14, paddingRight: 6, minHeight: 48 },
  body: { paddingHorizontal: 14, paddingVertical: 10, gap: 4 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 8, minHeight: 28, paddingHorizontal: 6, borderRadius: 9 },
  close: { width: 44, height: 44, alignItems: 'center' as const, justifyContent: 'center' as const },
});

/** The deed of a field: who it belongs to and what every step costs a guest. */
export function Deed({ tile, v, owner, onClose }: { tile: number; v: Pick<Match, 'land' | 'festival'>; owner: { name: string; color: string } | null; onClose: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const money = useMoney();
  const kind = TILES[tile]!;
  const ink = groundInk(tile);
  const own = v.land[tile];
  const r = regionOf(tile);
  return (
    <View style={styles.card} accessibilityViewIsModal={false}>
      <View style={[styles.head, { backgroundColor: ink }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="heading" numberOfLines={1} style={{ color: '#FFFFFF' }}>{tileName(tile)}</Text>
          <Text variant="caption" numberOfLines={1} style={{ color: '#FFFFFF', opacity: 0.9 }}>{r ? translateDynamic(`arcade.estate.region.${r}`) : kind.kind === 'sight' ? t('arcade.estate.sight') : t('arcade.estate.special')}</Text>
        </View>
        <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel={t('common.shared.close')}><Icon name="close" size={20} color="#FFFFFF" /></Pressable>
      </View>
      <View style={styles.body}>
        {r ? Array.from({ length: TOP_LEVEL + 1 }, (_, l) => (
          <View key={l} style={[styles.row, own?.level === l ? { backgroundColor: withAlpha(owner?.color ?? colors.primary, 0.32) } : null]}>
            <LevelIcon level={l} color={owner?.color ?? ink} size={22} />
            <Text variant="caption" style={{ flex: 1 }} numberOfLines={1}>{translateDynamic(`arcade.estate.level${l}`)}</Text>
            <Text variant="captionStrong" style={{ fontVariant: ['tabular-nums'] }}>{money(baseRent(tile, l))}</Text>
          </View>
        )) : kind.kind === 'sight' ? [1, 2, 3, 4].map((n) => (
          <View key={n} style={styles.row}>
            <Icon name="star" size={16} color={colors.warning} />
            <Text variant="caption" style={{ flex: 1 }}>{t('arcade.estate.sights', { count: n })}</Text>
            <Text variant="captionStrong">{money(sightRent(n))}</Text>
          </View>
        )) : <Text variant="caption" tone="secondary">{translateDynamic(`arcade.estate.about.${kind.id}`)}</Text>}
        {r || kind.kind === 'sight' ? (
          <Text variant="caption" tone="secondary" style={{ marginTop: 4 }}>
            {own && owner ? t('arcade.estate.ownedBy', { name: owner.name, rent: money(rentOf(v, tile)) }) : r ? t('arcade.estate.regionNote') : t('arcade.estate.sightNote')}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
