import { Linking } from 'react-native';

import { useT } from '@/core/i18n';
import { Screen } from '@/shared/components/Screen';
import { EmptyState } from '@/shared/components/StateViews';

import type { GateDecision } from './engine';
import { refreshAppGate } from './store';

/** Full-screen stop sign for "maintenance" and "update required". Shown instead of the whole app. */
export function AppGateScreen({ decision }: { decision: Exclude<GateDecision, { state: 'ok' }> }) {
  const t = useT();
  if (decision.state === 'maintenance') {
    return (
      <Screen scroll={false} safeTop>
        <EmptyState
          icon="construct-outline"
          title={t('common.appGate.maintenanceTitle')}
          description={t('common.appGate.maintenanceBody')}
          actionLabel={t('common.appGate.maintenanceRetry')}
          onAction={() => void refreshAppGate()}
        />
      </Screen>
    );
  }
  const url = decision.storeUrl;
  return (
    <Screen scroll={false} safeTop>
      <EmptyState
        icon="cloud-download-outline"
        title={t('common.appGate.updateTitle')}
        description={t('common.appGate.updateBody')}
        actionLabel={url ? t('common.appGate.updateButton') : undefined}
        onAction={url ? () => void Linking.openURL(url) : undefined}
      />
    </Screen>
  );
}
