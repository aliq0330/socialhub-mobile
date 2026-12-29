import { router } from 'expo-router';
import type { ComponentType, ReactNode } from 'react';

import { gateNote } from '@/core/appGate/engine';
import { useAppGateStore } from '@/core/appGate/store';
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

/** Instead of something an admin has closed for now. `note`: whose words it shows (a module id or `game:<id>`), else the usual sentence. `back`: for a page without a header of its own. */
export function ClosedPage({ note, back = false }: { note: string; back?: boolean }) {
  const t = useT();
  const words = useAppGateStore((s) => gateNote(s.config, note));
  return (
    <Screen scroll={false} safeTop>
      <EmptyState icon="lock-closed-outline" title={t('common.appGate.featureOffTitle')} description={words ?? t('common.appGate.featureOffBody')} actionLabel={back ? t('common.shared.back') : undefined} onAction={back ? () => (router.canGoBack() ? router.back() : router.replace(ROUTES.home)) : undefined} />
    </Screen>
  );
}

/** Renders `children` only while `moduleId` is available; otherwise a clear fallback. */
export function ModuleGate({ moduleId, children }: { moduleId: ModuleId; children: ReactNode }) {
  const t = useT();
  const available = useIsModuleAvailable(moduleId);
  if (available) return <>{children}</>;
  // An admin can switch a feature off for everyone without a release (docs/INFRASTRUCTURE-SEAMS.md).
  const by = moduleRegistry.switchedOffBy(moduleId);
  if (by) return <ClosedPage note={by} />;
  return (
    <Screen scroll={false} safeTop>
      <EmptyState
        icon="lock-closed-outline"
        title={t('home.moduleGate.moduleUnavailable')}
        description={describeUnavailable(moduleId)}
      />
    </Screen>
  );
}

/**
 * HOC for a card a module adds to another screen: while the module is not available the card is left out, so the screen around it keeps
 * working. Contributions and extensions are filtered by the registry already; this is for cards that are placed by hand.
 */
export function withSectionGate<P extends object>(moduleId: ModuleId, Component: ComponentType<P>): ComponentType<P> {
  function Gated(props: P) {
    return useIsModuleAvailable(moduleId) ? <Component {...props} /> : null;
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
