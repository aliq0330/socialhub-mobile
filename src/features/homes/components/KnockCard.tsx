import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { Avatar, Button, Card, Notice, Text } from '@/shared/components';

import { useKnocks } from '../hooks/useKnock';

/** Somebody is at my door: let them in or not. Nothing is drawn while nobody is. */
export function KnockCard() {
  const t = useT();
  const { waiting, answer, busy, problem } = useKnocks();
  const guest = waiting[0];
  if (!guest) return null;
  return (
    <Card>
      <View style={{ gap: 12 }} accessibilityLiveRegion="polite">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={guest.name} userId={guest.id} uri={guest.avatarUrl} size={44} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" numberOfLines={2}>
              {t('homes.knock.at', { name: guest.name })}
            </Text>
            <Text variant="caption" tone="secondary">
              {waiting.length > 1 ? t('homes.knock.more', { count: waiting.length - 1 }) : t('homes.knock.note')}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button flex compact label={t('homes.knock.open')} loading={busy === guest.id} onPress={() => answer(guest.id, true)} />
          <Button flex compact variant="outline" label={t('homes.knock.notNow')} disabled={busy !== null} onPress={() => answer(guest.id, false)} />
        </View>
        {problem ? <Notice tone="error" message={problem} /> : null}
      </View>
    </Card>
  );
}
