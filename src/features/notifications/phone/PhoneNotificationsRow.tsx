import { useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { useT } from '@/core/i18n';
import { useCurrentUserId } from '@/features/account/public';
import { Button, ListRow, Notice, Sheet, Text } from '@/shared/components';

import { askPermission, permission, phoneCanNotify, registerPhone, type PhonePermission } from './phone';

/** Settings: notifications while the app is closed. Says first what they are for, then lets the phone ask. Not shown where a phone cannot take them. */
export function PhoneNotificationsRow() {
  const t = useT();
  const userId = useCurrentUserId();
  const [state, setState] = useState<PhonePermission | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!phoneCanNotify) return undefined;
    const look = () => void permission().then(setState, () => undefined);
    look();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => sub.remove();
  }, []);

  if (!phoneCanNotify || !userId || state === null) return null;
  const allow = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const now = await askPermission();
      setState(now);
      if (now === 'on') {
        await registerPhone();
        setOpen(false);
      }
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  return (
    <>
      <ListRow icon="phone-portrait-outline" title={t('settings.phoneNotifications.title')} subtitle={t(state === 'on' ? 'settings.phoneNotifications.on' : 'settings.phoneNotifications.off')} onPress={() => setOpen(true)} />
      <Sheet visible={open} title={t('settings.phoneNotifications.title')} onClose={() => setOpen(false)}>
        <Text tone="secondary">{t(state === 'on' ? 'settings.phoneNotifications.onText' : state === 'blocked' ? 'settings.phoneNotifications.blockedText' : 'settings.phoneNotifications.askText')}</Text>
        {failed ? <Notice tone="error" message={t('settings.phoneNotifications.failed')} /> : null}
        {state === 'ask' ? (
          <Button label={t('settings.phoneNotifications.allow')} icon="bell" fullWidth loading={busy} onPress={() => void allow()} />
        ) : (
          <Button label={t('settings.phoneNotifications.openSettings')} variant="secondary" fullWidth onPress={() => void Linking.openSettings()} />
        )}
      </Sheet>
    </>
  );
}
