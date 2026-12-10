import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Button, Card, Notice, Screen, Text } from '@/shared/components';

import { formatClock } from '../engine/sync';
import { useQuickMatch } from '../hooks/useQuickMatch';
import { gameName } from '../labels';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.lg }, inner: { gap: t.spacing.md, alignItems: 'center' as const, paddingVertical: t.spacing.xl } });

/** Quick match: the server pairs people of similar skill (tolerance grows with waiting time) and opens a room. */
export function QuickMatchScreen({ gameId }: { gameId: string }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const { state, retry, cancel } = useQuickMatch(gameId);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (state.phase !== 'waiting') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [state.phase]);

  useEffect(() => {
    if (state.phase === 'matched') router.replace(ROUTES.gameRoom(state.roomId));
  }, [state]);

  const waited = state.phase === 'waiting' ? Math.max(0, (now - new Date(state.entry.queuedAt).getTime()) / 1000) : 0;

  return (
    <Screen title={gameName(gameId)}>
      <View style={styles.gap}>
        <Card>
          <View style={styles.inner}>
            {state.phase === 'joining' || state.phase === 'waiting' ? <ActivityIndicator color={colors.primary} size="large" /> : null}
            {state.phase === 'joining' ? <Text variant="subheading">{t('games.match.joining')}</Text> : null}
            {state.phase === 'waiting' ? (
              <>
                <Text variant="subheading">{t('games.match.searching')}</Text>
                <Text variant="body" tone="secondary">{t('games.match.waited', { time: formatClock(waited) })}</Text>
              </>
            ) : null}
            {state.phase === 'matched' ? <Text variant="subheading">{t('games.match.found')}</Text> : null}
            {state.phase === 'expired' ? <Text variant="body" tone="secondary">{t('games.match.expired')}</Text> : null}
          </View>
        </Card>
        {state.phase === 'error' ? <Notice tone="error" message={state.message} /> : null}
        {state.phase === 'waiting' || state.phase === 'joining' ? (
          <>
            <Text variant="caption" tone="secondary">{t('games.match.hint')}</Text>
            <Button label={t('games.match.cancel')} variant="secondary" onPress={() => void cancel()} />
          </>
        ) : null}
        {state.phase === 'expired' || state.phase === 'error' ? <Button label={t('games.match.retry')} icon="refresh" onPress={() => void retry()} /> : null}
      </View>
    </Screen>
  );
}
