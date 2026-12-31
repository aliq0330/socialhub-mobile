import { router } from 'expo-router';
import { useState } from 'react';

import { ROUTES } from '@/core/config';
import { translate, useT } from '@/core/i18n';
import { ActionMenu, Button, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Notice, Screen, Toggle } from '@/shared/components';

import { GameStatsVisibility } from '../components/GameStatsVisibility';
import { usePrivacySettings, useUpdatePrivacySettings } from '../hooks/useAccountData';
import { useAuthState } from '../hooks/useAuth';
import type { MessagePolicy, PrivacySettings, ProfileVisibility } from '../types';

const VISIBILITY: { value: ProfileVisibility; label: string }[] = [
  { value: 'public', get label() { return translate('settings.privacySettingsScreen.everyone'); } },
  { value: 'friends', get label() { return translate('common.shared.friends'); } },
  { value: 'private', get label() { return translate('settings.privacySettingsScreen.private'); } },
];
const AUDIENCE: { value: MessagePolicy; label: string }[] = [
  { value: 'everyone', get label() { return translate('settings.privacySettingsScreen.everyone'); } },
  { value: 'friends', get label() { return translate('common.shared.friends'); } },
  { value: 'nobody', get label() { return translate('settings.privacySettingsScreen.nobody'); } },
];

type Picker = 'profileVisibility' | 'allowMessages' | 'allowInvites';

export function PrivacySettingsScreen() {
  const t = useT();
  const { status } = useAuthState();
  const query = usePrivacySettings();
  const update = useUpdatePrivacySettings();
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState<Picker | null>(null);

  if (query.isPending) return <Screen scroll={false}><LoadingState layout="list" count={3} /></Screen>;
  if (query.isError) return <Screen scroll={false}><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></Screen>;
  if (!query.data) return <Screen scroll={false}><EmptyState icon="shield-outline" title={t('settings.privacySettingsScreen.privacySettings')} description={t('settings.privacySettingsScreen.signManageThem')} /></Screen>;
  const settings: PrivacySettings = query.data;

  const change = async (patch: Partial<Omit<PrivacySettings, 'updatedAt'>>) => {
    setError(null);
    try {
      await update.mutateAsync(patch);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('settings.privacySettingsScreen.changeCouldSaved'));
    }
  };

  const rows: { key: Picker; icon: 'people' | 'messages' | 'mail'; title: string }[] = [
    { key: 'profileVisibility', icon: 'people', title: t('settings.privacySettingsScreen.whoSeeProfile') },
    { key: 'allowMessages', icon: 'messages', title: t('settings.privacySettingsScreen.whoMessageMe') },
    { key: 'allowInvites', icon: 'mail', title: t('settings.privacySettingsScreen.whoInviteMe') },
  ];
  const options: { value: string; label: string }[] = picker === 'profileVisibility' ? VISIBILITY : AUDIENCE;
  const labelOf = (key: Picker) => (key === 'profileVisibility' ? VISIBILITY : AUDIENCE).find((o) => o.value === settings[key])?.label;
  const toggle = (key: 'showOnlineStatus' | 'showLocation' | 'searchable' | 'showFrame' | 'allowFriendRequests', icon: 'globe' | 'pin' | 'search' | 'palette' | 'person-add-outline', title: string, subtitle?: string) => (
    <ListRow icon={icon} title={title} subtitle={subtitle} trailing={<Toggle value={settings[key]} onValueChange={(value) => void change({ [key]: value })} accessibilityLabel={title} />} />
  );

  return (
    <Screen gap={12}>
      {status === 'demo' ? <Notice tone="warning" title={t('common.shared.demoMode')} message={t('settings.privacySettingsScreen.theseChoicesKeptMemorySession')} /> : null}
      {error ? <Notice tone="error" message={error} /> : null}

      <ListGroup title={t('settings.privacySettingsScreen.who')}>
        {rows.map((r) => (
          <ListRow key={r.key} icon={r.icon} title={r.title} subtitle={labelOf(r.key)} onPress={() => setPicker(r.key)} />
        ))}
      </ListGroup>
      <ListGroup title={t('settings.privacySettingsScreen.visibility')}>
        {toggle('showOnlineStatus', 'globe', t('settings.privacySettingsScreen.showWhenIAmOnline'))}
        {toggle('showLocation', 'pin', t('settings.privacySettingsScreen.showLocation'))}
        {toggle('searchable', 'search', t('settings.privacySettingsScreen.searchable'))}
        {toggle('showFrame', 'palette', t('settings.privacySettingsScreen.showFrame'), t(settings.showFrame ? 'settings.privacySettingsScreen.showFrameOn' : 'settings.privacySettingsScreen.showFrameOff'))}
      </ListGroup>
      <GameStatsVisibility />
      <Notice tone="info" icon="shield" message={t('settings.privacySettingsScreen.textNote')} />
      <Button label={t('settings.privacySettingsScreen.readText')} variant="secondary" fullWidth onPress={() => router.push(ROUTES.privacyText)} />
      <Button label={t('settings.privacySettingsScreen.readTerms')} variant="secondary" fullWidth onPress={() => router.push(ROUTES.terms)} />
      <ListGroup title={t('common.shared.friends')}>
        {toggle('allowFriendRequests', 'person-add-outline', t('settings.privacySettingsScreen.allowFriendRequests'))}
      </ListGroup>

      <ActionMenu
        visible={picker !== null}
        title={rows.find((r) => r.key === picker)?.title ?? ''}
        onClose={() => setPicker(null)}
        actions={options.map((o) => ({ key: o.value, label: o.label, selected: picker !== null && settings[picker] === o.value, onPress: () => { if (picker) void change({ [picker]: o.value }); } }))}
      />
    </Screen>
  );
}
