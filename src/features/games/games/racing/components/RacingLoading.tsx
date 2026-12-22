import { View } from 'react-native';

import { formatPercent, useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { ProgressBar, Text } from '@/shared/components';

import { CarPicture } from './CarPicture';

const createStyles = (t: Theme) => ({
  cover: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center' as const, justifyContent: 'center' as const, padding: t.spacing.lg, gap: t.spacing.md, backgroundColor: t.colors.overlay },
  name: { color: t.colors.onAccent, fontSize: 26, lineHeight: 31, fontWeight: '900' as const, fontStyle: 'italic' as const, letterSpacing: 1 },
  light: { color: t.colors.onAccent },
  bar: { width: 220 },
});

/** While the circuit and the cars load: the car, the circuit's name and how far it is. */
export function RacingLoading({ vehicleId, trackId, progress, maxWidth, hint }: { vehicleId: string; trackId: string; progress: number; maxWidth: number; hint?: string }) {
  const t = useT();
  const td = useTDynamic();
  const styles = useStyles(createStyles);
  const share = Math.min(1, Math.max(0, progress));
  return (
    <View style={styles.cover}>
      <CarPicture vehicleId={vehicleId} width={Math.min(360, maxWidth * 0.8)} />
      <Text style={styles.name}>{td(`games.racing.tracks.${trackId}.name`)}</Text>
      <View style={styles.bar}>
        <ProgressBar value={share} />
      </View>
      <Text variant="caption" style={styles.light}>{`${t('games.racing.loading')} ${formatPercent(share)}`}</Text>
      {hint ? <Text variant="caption" style={styles.light}>{hint}</Text> : null}
    </View>
  );
}
