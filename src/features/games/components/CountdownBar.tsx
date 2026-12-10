import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { ProgressBar, Text } from '@/shared/components';

import { useCountdown } from '../hooks/useGameRoom';

const createStyles = (t: Theme) => ({ wrap: { gap: t.spacing.xs }, row: { flexDirection: 'row' as const, justifyContent: 'flex-end' as const } });

/**
 * Time left on the current phase, from the server deadline corrected by the measured clock offset. Display only: the server
 * decides whether a move was in time.
 */
export function CountdownBar({ deadline, offset, totalSeconds }: { deadline: string | null; offset: number; totalSeconds: number }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const left = useCountdown(deadline, offset);
  if (left === null) return null;
  const secs = Math.ceil(left / 1000);
  return (
    <View style={styles.wrap}>
      <ProgressBar value={totalSeconds > 0 ? Math.min(1, left / (totalSeconds * 1000)) : 0} height={6} />
      <View style={styles.row}>
        <Text variant="captionStrong" tone={secs <= 5 ? 'danger' : 'secondary'}>{t('games.play.timeLeft', { count: secs })}</Text>
      </View>
    </View>
  );
}
