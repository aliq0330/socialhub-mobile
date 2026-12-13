import { router } from 'expo-router';
import type { ComponentType, ReactNode } from 'react';

import { useFeatureDisabled } from '@/core/appGate';
import { ROUTES } from '@/core/config';
import { Screen } from '@/shared/components/Screen';
import { EmptyState } from '@/shared/components/StateViews';

import { useIsModuleAvailable } from './hooks';
import { moduleRegistry } from './instance';
import { moduleName } from './labels';
import type { ModuleId } from './types';
import { translate, useT } from '@/core/i18n';

function describeUnavailable(moduleId: ModuleId): string {
  const reason = moduleRegistry.getUnavailableReason(moduleId);
  const manifest = moduleRegistry.getManifest(moduleId);
  const name = manifest ? moduleName(manifest) : moduleId;
  switch (reason?.code) {
    case 'not-registered':
      return translate('home.moduleGate.notInstalled', { name });
    case 'missing-dependency':
      return translate('home.moduleGate.needsModules', { name, modules: reason.moduleIds.join(', ') });
    default:
      return translate('home.moduleGate.turnedOff', { name });
  }
}

/** Renders `children` only while `moduleId` is available; otherwise a clear fallback. */
export function ModuleGate({ moduleId, children }: { moduleId: ModuleId; children: ReactNode }) {
  const t = useT();
  const available = useIsModuleAvailable(moduleId);
  // Remote kill switch (docs/INFRASTRUCTURE-SEAMS.md): the owner can switch a feature off for everyone without a release.
  const switchedOff = useFeatureDisabled(moduleId);
  if (switchedOff) {
    return (
      <Screen scroll={false} safeTop>
        <EmptyState icon="lock-closed-outline" title={t('common.appGate.featureOffTitle')} description={t('common.appGate.featureOffBody')} />
      </Screen>
    );
  }
  if (available) return <>{children}</>;
  return (
    <Screen scroll={false} safeTop>
      <EmptyState
        icon="lock-closed-outline"
        title={t('home.moduleGate.moduleUnavailable')}
        description={describeUnavailable(moduleId)}
        actionLabel={t('common.shared.openSettings')}
        onAction={() => router.push(ROUTES.settings)}
      />
    </Screen>
  );
}

/**
 * HOC for a card a module adds to another screen (profile, public profile): while the remote kill switch is on for `moduleId`
 * the card is simply left out, so the screen around it keeps working.
 */
export function withSectionGate<P extends object>(moduleId: ModuleId, Component: ComponentType<P>): ComponentType<P> {
  function Gated(props: P) {
    const switchedOff = useFeatureDisabled(moduleId);
    if (switchedOff) return null;
    return <Component {...props} />;
  }
  Gated.displayName = `SectionGate(${moduleId})`;
  return Gated;
}

/** HOC form of `ModuleGate`, used by features to export gated screens. */
export function withModuleGate<P extends object>(moduleId: ModuleId, Component: ComponentType<P>): ComponentType<P> {
  function Gated(props: P) {
    return (
      <ModuleGate moduleId={moduleId}>
        <Component {...props} />
      </ModuleGate>
    );
  }
  Gated.displayName = `ModuleGate(${moduleId})`;
  return Gated;
}
