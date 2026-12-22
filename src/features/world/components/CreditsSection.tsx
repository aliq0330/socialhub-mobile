import { router } from 'expo-router';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { ListGroup, ListRow } from '@/shared/components';

/** Settings → Credits: the makers of the 3D venues' models and pictures. */
export function CreditsSection() {
  const t = useT();
  return (
    <ListGroup title={t('multiplayer.credits.section')}>
      <ListRow title={t('multiplayer.credits.title')} subtitle={t('multiplayer.credits.hint')} onPress={() => router.push(ROUTES.worldCredits)} />
    </ListGroup>
  );
}
