import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { FIRST_STEPS_EXTENSION, useFirstStepsOpen, type FirstStep } from '@/core/firstSteps';
import { useT } from '@/core/i18n';
import { moduleRegistry, useModuleRegistryVersion } from '@/core/modules';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { Card, Icon, IconButton, ProgressBar, Text } from '@/shared/components';

import { useCurrentUserId } from '../hooks/useAuth';
import { DEMO_USER_ID } from '../services';

const createStyles = (t: Theme) => ({
  head: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  step: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 60, paddingVertical: 8, paddingHorizontal: 12, borderRadius: t.radius.lg, backgroundColor: t.colors.surfaceSecondary },
  mark: { width: 40, height: 40, borderRadius: 20, alignItems: 'center' as const, justifyContent: 'center' as const },
});
const keyOf = (userId: string) => `first-steps.closed:${userId}`;

/**
 * The card somebody new sees on the Home tab: their avatar, a first game, a first friend. Only the next step is lit, so there is one thing to do. It goes for good on
 * this phone when all steps are done or when it is closed, and never appears before every answer is known (an older account sees nothing).
 */
export function FirstSteps() {
  const userId = useCurrentUserId();
  const [closed, setClosed] = useState<string | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const version = useModuleRegistryVersion();
  const steps = useMemo(() => [...moduleRegistry.getExtensions<FirstStep>(FIRST_STEPS_EXTENSION)].sort((a, b) => a.order - b.order), [version]);

  useEffect(() => {
    if (!userId || userId === DEMO_USER_ID) return;
    let alive = true;
    const answer = (was: string | null) => {
      if (!alive) return;
      if (was) setClosed(userId);
      setAsked(userId);
    };
    AsyncStorage.getItem(keyOf(userId)).then(answer, () => answer(null));
    return () => {
      alive = false;
    };
  }, [userId]);

  const close = useCallback(() => {
    if (!userId) return;
    setClosed(userId);
    void AsyncStorage.setItem(keyOf(userId), '1').catch(() => undefined);
  }, [userId]);

  if (!userId || asked !== userId || closed === userId || steps.length < 2) return null;
  // the steps ask their own modules (hooks): another list of steps is another card
  return <StepsCard key={steps.map((s) => s.id).join()} steps={steps} onClose={close} />;
}

function StepsCard({ steps, onClose }: { steps: readonly FirstStep[]; onClose: () => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  // eslint-disable-next-line react-hooks/rules-of-hooks -- the list never changes while this card stands (its key)
  const done = steps.map((s) => s.useDone());
  const known = done.every((d) => d !== null);
  const count = done.filter(Boolean).length;
  const finished = known && count === steps.length;
  const open = known && !finished;

  useEffect(() => {
    useFirstStepsOpen.setState({ open });
    return () => useFirstStepsOpen.setState({ open: false });
  }, [open]);
  useEffect(() => {
    if (finished) onClose();
  }, [finished, onClose]);

  if (!open) return null;
  const next = done.indexOf(false);
  // what is left comes first: on a small phone the next step is seen without scrolling
  const order = steps.map((_, i) => i).sort((a, b) => Number(done[a]) - Number(done[b]) || a - b);
  return (
    <Card>
      <View style={{ gap: 10 }}>
        <View style={styles.head}>
          <View style={styles.grow}>
            <Text variant="heading" accessibilityRole="header">{t('home.firstSteps.title')}</Text>
            <Text variant="caption" tone="secondary">{t('home.firstSteps.progress', { done: count, total: steps.length })}</Text>
          </View>
          <IconButton icon="close" variant="ghost" label={t('home.firstSteps.close')} onPress={onClose} />
        </View>
        <ProgressBar value={count / steps.length} />
        {order.map((i) => {
          const s = steps[i]!;
          const lit = i === next;
          const did = !!done[i];
          return (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              accessibilityState={{ checked: did }}
              accessibilityLabel={`${s.title()}. ${did ? t('home.firstSteps.done') : s.text()}`}
              onPress={s.open}
              style={({ pressed }) => [styles.step, lit && { backgroundColor: colors.primary }, pressed && { opacity: 0.8 }]}
            >
              <View style={[styles.mark, { backgroundColor: lit ? colors.onPrimary : colors.surface }]}>
                <Icon name={did ? 'check' : s.icon} size={20} color={lit ? colors.primary : did ? colors.success : colors.text} />
              </View>
              <View style={styles.grow}>
                <Text variant="bodyStrong" style={{ color: lit ? colors.onPrimary : colors.text }}>{s.title()}</Text>
                <Text variant="caption" style={{ color: lit ? colors.onPrimary : colors.textSecondary }}>{did ? t('home.firstSteps.done') : s.text()}</Text>
              </View>
              {did ? null : <Icon name="chevron-right" size={18} color={lit ? colors.onPrimary : colors.textSecondary} />}
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}
