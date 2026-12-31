import { useState } from 'react';
import { View } from 'react-native';

import { translate, useT } from '@/core/i18n';
import { ActionMenu, ListGroup, ListRow, Notice, Text } from '@/shared/components';

import { usePrivacySettings, useUpdatePrivacySettings } from '../hooks/useAccountData';
import type { ProfileVisibility } from '../types';

const OPTIONS: { value: ProfileVisibility; label: string }[] = [
  { value: 'public', get label() { return translate('settings.privacySettingsScreen.everyone'); } },
  { value: 'friends', get label() { return translate('common.shared.friends'); } },
  { value: 'private', get label() { return translate('settings.gameStats.onlyMe'); } },
];

/** Who may see my game statistics: the same setting on the privacy page and on my statistics (the owner's wish). The server enforces it (`can_view_game_stats`). */
export function GameStatsVisibility() {
  const t = useT();
  const settings = usePrivacySettings().data;
  const update = useUpdatePrivacySettings();
  const [open, setOpen] = useState(false);
  // a server that does not know the setting yet: nothing to choose
  if (!settings?.showGameStats) return null;
  const now = settings.showGameStats;
  return (
    <View style={{ gap: 8 }}>
      <ListGroup title={t('settings.gameStats.group')}>
        <ListRow icon="chart" title={t('settings.gameStats.who')} subtitle={OPTIONS.find((o) => o.value === now)?.label} disabled={update.isPending} onPress={() => setOpen(true)} />
      </ListGroup>
      <Text variant="caption" tone="secondary">{t('settings.gameStats.note')}</Text>
      {update.isError ? <Notice tone="error" message={update.error.message} /> : null}
      <ActionMenu visible={open} title={t('settings.gameStats.who')} onClose={() => setOpen(false)}
        actions={OPTIONS.map((o) => ({ key: o.value, label: o.label, selected: o.value === now, onPress: () => update.mutate({ showGameStats: o.value }) }))} />
    </View>
  );
}
