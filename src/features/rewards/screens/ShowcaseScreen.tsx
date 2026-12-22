import { useState } from 'react';
import { View } from 'react-native';

import { FRAME_ART } from '@/core/frames';
import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { useMyProfile } from '@/features/account/public';
import { Avatar, Badge, Card, EmptyState, ErrorState, LoadingState, Notice, Screen, SectionHeader, Text } from '@/shared/components';

import { RewardGrid, RewardTile } from '../components/RewardGrid';
import { useEconomyLabels } from '../components/economyLabels';
import { itemLook } from '../components/itemLook';
import { usableIn } from '../engine/economy';
import { useEconomyMe, useEconomyUser, useItemsOfScopes, useSetShowcase } from '../hooks/useEconomy';

const SHOWCASE_SLOTS = 8;

/** The showcase: which owned items (up to 8, those allowed outside their game) appear on the profile and in supported 3D venues. */
export function ShowcaseScreen() {
  const t = useT();
  const { colors } = useTheme();
  const labels = useEconomyLabels();
  const { live } = useEconomyUser();
  const profile = useMyProfile().data;
  const me = useEconomyMe();
  const scopes = ['global', ...(me.data?.games ?? [])];
  const queries = useItemsOfScopes(scopes);
  const save = useSetShowcase();
  const [error, setError] = useState<string | null>(null);

  if (!live) return <Screen><EmptyState icon="log-in-outline" title={t('rewards.economy.signInTitle')} description={t('rewards.economy.signInHint')} /></Screen>;
  if (me.isPending || queries.some((q) => q.isPending)) return <Screen><LoadingState layout="list" count={3} /></Screen>;
  const failed = queries.find((q) => q.isError) ?? (me.isError ? me : undefined);
  if (failed) return <Screen><ErrorState message={failed.error?.message} onRetry={() => void failed.refetch()} /></Screen>;

  const shown = save.isPending ? (save.variables ?? []) : (me.data?.showcase ?? []);
  const candidates = queries
    .flatMap((q) => q.data?.items ?? [])
    .filter((i) => i.owned && (usableIn(i, 'profile') || usableIn(i, 'venue')))
    .sort((a, b) => Number(shown.includes(b.id)) - Number(shown.includes(a.id)));
  const name = profile?.displayName ?? profile?.username ?? '';
  const title = me.data?.worn.title;

  const toggle = async (id: string) => {
    setError(null);
    if (!shown.includes(id) && shown.length >= SHOWCASE_SLOTS) {
      setError(t('rewards.showcase.full', { max: SHOWCASE_SLOTS }));
      return;
    }
    try {
      await save.mutateAsync(shown.includes(id) ? shown.filter((x) => x !== id) : [...shown, id]);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.shared.somethingWentWrongPleaseTry'));
    }
  };

  return (
    <Screen gap={12}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={name} uri={profile?.avatarUrl} userId={profile?.id} size={64} ring />
          <View style={{ alignItems: 'flex-start', gap: 8 }}>
            <Text variant="subheading">{name}</Text>
            {title ? <Badge label={labels.item(title)} tone="primary" /> : null}
          </View>
        </View>
      </Card>
      <SectionHeader flush title={t('rewards.showcase.shown')} />
      {error ? <Notice tone="error" message={error} /> : null}
      {candidates.length === 0 ? <EmptyState icon="images-outline" title={t('rewards.showcase.empty')} description={t('rewards.showcase.emptyHint')} /> : null}
      <RewardGrid>
        {candidates.map((i) => {
          const look = itemLook(i.slot, i.category);
          const on = shown.includes(i.id);
          return (
            <RewardTile key={i.id} name={labels.item(i.id)} icon={look.icon} color={FRAME_ART[i.id] ? colors.covers.locked : colors.covers[look.cover]} picture={FRAME_ART[i.id] ? <Avatar name={name} uri={profile?.avatarUrl} userId={profile?.id} frame={i.id} size={84} /> : undefined} action={on ? t('rewards.showcase.remove') : t('rewards.showcase.add')} primary={!on} busy={save.isPending && (save.variables?.includes(i.id) ?? false) !== on} onAction={() => void toggle(i.id)} />
          );
        })}
      </RewardGrid>
      <Text variant="caption" tone="muted">{t('rewards.showcase.hint', { max: SHOWCASE_SLOTS })}</Text>
    </Screen>
  );
}
