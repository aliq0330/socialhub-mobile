import { View } from 'react-native';

import { useLanguage, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Text } from '@/shared/components';

import type { Label } from '../../editor/marks';
import { roomName } from '../../names';
import { useLengths } from './lengths';

export type PlacedLabel = Label & { px: number; py: number };

const createStyles = (t: Theme) => ({
  box: { position: 'absolute' as const, width: 110, alignItems: 'center' as const },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: t.colors.hud },
  main: { backgroundColor: t.colors.inverse },
  text: { color: t.colors.onHud, fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums' as const] },
  textMain: { color: t.colors.onInverse, fontWeight: '700' as const },
  name: { color: t.colors.onHud, fontSize: 12, lineHeight: 15, fontWeight: '700' as const },
});

/** Lengths, areas and room names over the picture. */
export function MeasureLabels({ labels }: { labels: readonly PlacedLabel[] }) {
  const styles = useStyles(createStyles);
  const t = useT();
  useLanguage();
  const len = useLengths();
  return (
    <>
      {labels.map((l) => (
        <View key={l.id} pointerEvents="none" style={[styles.box, { left: l.px - 55, top: l.py - (l.tone === 'name' ? 18 : 10) }]}>
          <View style={[styles.pill, l.tone === 'main' && styles.main]}>
            {l.name ? (
              <Text style={styles.name} numberOfLines={1}>
                {roomName(l.name)}
              </Text>
            ) : null}
            <Text style={[styles.text, l.tone === 'main' && styles.textMain]} numberOfLines={1}>
              {l.unit === 'deg' ? t('homes.measure.deg', { n: Math.round(l.value) }) : l.unit === 'm2' ? len.area(l.value) : len.metres(l.value)}
            </Text>
          </View>
        </View>
      ))}
    </>
  );
}
