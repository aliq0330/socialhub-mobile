import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Badge, Button, Card, Chip, EmptyState, ErrorState, LoadingState, Notice, Screen, Text } from '@/shared/components';

import { RARITY_TONE, useEconomyLabels } from '../components/economyLabels';
import { usableIn } from '../engine/economy';
import { useEconomyMe, useEconomyUser, useItemsOfScopes, useSetShowcase } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.lg },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
});

const SHOWCASE_SLOTS = 8;

/** The global showcase: choose up to 8 owned items that may leave their game (profile / venue contexts) to show on the profile and in supported 3D venues. */
export function ShowcaseScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const me = useEconomyMe();
  const scopes = ['global', ...(me.data?.games ?? [])];
  const queries = useItemsOfScopes(scopes);
  const save = useSetShowcase();
  const [picked, setPicked] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const stored = me.data?.showcase;
  const key = (stored ?? []).join(',');
  useEffect(() => {
    if (stored) setPicked(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;
  if (me.isPending || queries.some((q) => q.isPending)) return <Screen><LoadingState layout="list" count={3} /></Screen>;
  const failed = queries.find((q) => q.isError) ?? (me.isError ? me : undefined);
  if (failed) return <Screen><ErrorState message={failed.error?.message} onRetry={() => void failed.refetch()} /></Screen>;

  const candidates = queries.flatMap((q) => q.data?.items ?? []).filter((i) => i.owned && (usableIn(i, 'profile') || usableIn(i, 'venue')));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= SHOWCASE_SLOTS ? p : [...p, id]));
  const onSave = async () => {
    setNotice(null);
    try {
      await save.mutateAsync(picked);
      setNotice({ tone: 'success', message: t('rewards.showcase.saved') });
    } catch (e) {
      setNotice({ tone: 'error', message: e instanceof Error ? e.message : t('common.shared.somethingWentWrongPleaseTry') });
    }
  };

  return (
    <Screen>
      <View style={styles.gap}>
        <Text variant="caption" tone="secondary">{t('rewards.showcase.hint', { max: SHOWCASE_SLOTS })}</Text>
        <Text variant="captionStrong">{t('rewards.showcase.count', { count: picked.length, max: SHOWCASE_SLOTS })}</Text>
        {candidates.length === 0 ? (
          <EmptyState icon="images-outline" title={t('rewards.showcase.empty')} description={t('rewards.showcase.emptyHint')} />
        ) : (
          <Card style={{ gap: 12 }}>
            <View style={styles.chips}>
              {candidates.map((i) => <Chip key={i.id} label={labels.item(i.id)} selected={picked.includes(i.id)} onPress={() => toggle(i.id)} />)}
            </View>
            <View style={styles.chips}>
              {candidates.filter((i) => picked.includes(i.id)).map((i) => <Badge key={i.id} label={labels.rarity(i.rarity)} tone={RARITY_TONE[i.rarity]} />)}
            </View>
          </Card>
        )}
        {notice ? <Notice tone={notice.tone} message={notice.message} /> : null}
        <Button label={t('rewards.showcase.save')} icon="save-outline" loading={save.isPending} onPress={() => void onSave()} />
      </View>
    </Screen>
  );
}
