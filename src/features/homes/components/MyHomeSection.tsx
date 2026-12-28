import { router } from 'expo-router';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useWorldContext } from '@/features/world';
import { Button, ImageTile, Notice, SectionHeader } from '@/shared/components';

import { useHomePhoto } from '../hooks/homePhoto';
import { useEnterHome } from '../hooks/useEnterHome';
import { useHomeSession } from '../hooks/useHomeSession';

/** "My home" on my own profile: one tap goes inside; without a home yet, to the page that makes one. */
export function MyHomeSection() {
  const t = useT();
  const { me } = useWorldContext();
  const home = useHomeSession();
  const { enter, busy, problem } = useEnterHome(home);
  const photo = useHomePhoto(me.userId);
  const open = () => router.push(ROUTES.homes);
  const has = !!home.view.history;
  // Until the server answered (or when it did not) nothing is promised: the tile leads to the page of the home.
  const none = home.ready && !home.error && !has;
  const title = has ? home.view.info?.name || t('homes.hub.title') : none ? t('homes.hub.build') : t('homes.hub.title');
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader flush title={t('homes.hub.title')} actionLabel={t('homes.hub.open')} onActionPress={open} />
      <ImageTile
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        source={has && photo.uri ? { uri: photo.uri } : (require('../../../../assets/homes/cover.jpg') as number)}
        height={200}
        radius={28}
        title={title}
        subtitle={none ? t('homes.hub.buildNote') : undefined}
        onPress={has ? () => void enter() : open}
        accessibilityLabel={has ? t('homes.hub.enter') : title}
      />
      {has ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button icon="login" label={t('homes.hub.enter')} fullWidth loading={busy} onPress={() => void enter()} />
          </View>
          <View style={{ flex: 1 }}>
            <Button icon="pen" variant="secondary" label={t('homes.hub.edit')} fullWidth onPress={() => router.push(ROUTES.homeEditor)} />
          </View>
        </View>
      ) : null}
      {problem ? <Notice tone="error" message={problem} /> : null}
    </View>
  );
}
