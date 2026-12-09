import { router } from 'expo-router';
import type { ComponentType, ReactNode } from 'react';

import { ROUTES } from '@/core/config';
import { Screen } from '@/shared/components/Screen';
import { EmptyState } from '@/shared/components/StateViews';

import { useIsModuleAvailable } from './hooks';
import { moduleRegistry } from './instance';
import type { ModuleId } from './types';

function describeUnavailable(moduleId: ModuleId): string {
  const reason = moduleRegistry.getUnavailableReason(moduleId);
  const name = moduleRegistry.getManifest(moduleId)?.name ?? moduleId;
  switch (reason?.code) {
    case 'not-registered':
      return `The ${name} module is not installed in this build.`;
    case 'missing-dependency':
      return `${name} needs these modules first: ${reason.moduleIds.join(', ')}.`;
    default:
      return `The ${name} module is turned off. You can enable it in Settings.`;
  }
}

/** Renders `children` only while `moduleId` is available; otherwise a clear fallback. */
export function ModuleGate({ moduleId, children }: { moduleId: ModuleId; children: ReactNode }) {
  const available = useIsModuleAvailable(moduleId);
  if (available) return <>{children}</>;
  return (
    <Screen scroll={false} safeTop>
      <EmptyState
        icon="lock-closed-outline"
        title="Module unavailable"
        description={describeUnavailable(moduleId)}
        actionLabel="Open settings"
        onAction={() => router.push(ROUTES.settings)}
      />
    </Screen>
  );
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
