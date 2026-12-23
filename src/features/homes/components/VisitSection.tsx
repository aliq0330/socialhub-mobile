import { View } from 'react-native';

import { useT } from '@/core/i18n';
import type { PublicProfileSectionProps } from '@/features/account/public';
import { Button, Card, Notice, Text } from '@/shared/components';

import { useOpenHomes } from '../hooks/useOpenHomes';
import { useVisit } from '../hooks/useVisit';

/** The home of somebody whose profile is open, when it lets me in. */
export function VisitSection({ userId, isMine }: PublicProfileSectionProps) {
  const t = useT();
  const { data } = useOpenHomes();
  const { visit, busy, problem } = useVisit();
  const home = isMine ? undefined : data?.find((h) => h.ownerId === userId);
  if (!home) return null;
  return (
    <Card>
      <View style={{ gap: 10 }}>
        <Text variant="bodyStrong">{home.name}</Text>
        <Text variant="caption" tone="secondary">
          {t('homes.hub.things', { count: home.items })}
        </Text>
        <Button compact icon="home" label={t('homes.visit.go')} loading={busy === userId} onPress={() => void visit(userId)} />
        {problem ? <Notice tone="error" message={problem} /> : null}
      </View>
    </Card>
  );
}
