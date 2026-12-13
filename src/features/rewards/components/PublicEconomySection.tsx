import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import type { PublicProfileSectionProps } from '@/features/account/public';
import { Badge, Card, ListItem, SectionHeader, Skeleton, Text } from '@/shared/components';

import { RARITY_TONE, useEconomyLabels } from './economyLabels';
import { usePublicEconomy } from '../hooks/useEconomy';

const createStyles = (t: Theme) => ({
  gap: { gap: t.spacing.md },
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
});

/**
 * What anyone who may see a profile sees of its progression: global level, worn title, game careers, showcase and rare badges. Never coins
 * or the wallet. Shown on another person's public profile (extension of the account module).
 */
export function PublicEconomySection({ userId }: PublicProfileSectionProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const labels = useEconomyLabels();
  const q = usePublicEconomy(userId);
  if (q.isPending) return <Skeleton height={96} />;
  const d = q.data;
  if (!d) return null;
  const title = d.worn.title;
  return (
    <View style={styles.gap}>
      <SectionHeader title={t('rewards.public.title')} />
      <Card style={styles.gap}>
        <View style={styles.chips}>
          <Badge label={t('rewards.public.level', { level: d.level })} tone="primary" icon="trending-up-outline" />
          {title ? <Badge label={labels.item(title)} tone="warning" icon="ribbon-outline" /> : null}
          {d.achievements > 0 ? <Badge label={t('rewards.public.achievements', { count: d.achievements })} tone="info" icon="trophy-outline" /> : null}
        </View>
        {d.careers.length > 0 ? (
          <View>
            {d.careers.map((c) => (
              <ListItem key={c.gameId} title={labels.scope(c.gameId)} subtitle={t('rewards.center.careerLine', { games: c.games, wins: c.wins })} trailing={<Badge label={t('rewards.economy.levelValue', { level: c.level })} tone="neutral" />} />
            ))}
          </View>
        ) : null}
        {d.showcase.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text variant="captionStrong" tone="secondary">{t('rewards.showcase.title')}</Text>
            <View style={styles.chips}>
              {d.showcase.map((s) => <Badge key={s.id} label={labels.item(s.id)} tone={RARITY_TONE[s.rarity]} />)}
            </View>
          </View>
        ) : null}
        {d.rare.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text variant="captionStrong" tone="secondary">{t('rewards.public.rare')}</Text>
            <View style={styles.chips}>
              {d.rare.map((s) => <Badge key={s.id} label={labels.item(s.id)} tone={RARITY_TONE[s.rarity]} icon="star" />)}
            </View>
          </View>
        ) : null}
        <Text variant="caption" tone="muted">{t('rewards.public.xp', { xp: formatNumber(d.xp) })}</Text>
      </Card>
    </View>
  );
}
