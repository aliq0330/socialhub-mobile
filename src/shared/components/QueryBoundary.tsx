import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';

import type { IconName } from './Icon';
import { EmptyState, ErrorState, LoadingState } from './StateViews';

interface QueryBoundaryProps<T> {
  query: Pick<UseQueryResult<T[]>, 'data' | 'isPending' | 'isError' | 'refetch'> & { error?: Error | null };
  loadingLayout?: 'row' | 'list';
  loadingCount?: number;
  emptyTitle: string;
  emptyDescription?: string;
  emptyIcon?: IconName;
  /** Rendered only when data is loaded and non-empty. */
  children: (data: T[]) => ReactNode;
}

/**
 * Renders the loading, error and empty states of a list query so features
 * do not re-implement them.
 */
export function QueryBoundary<T>({
  query,
  loadingLayout,
  loadingCount,
  emptyTitle,
  emptyDescription,
  emptyIcon,
  children,
}: QueryBoundaryProps<T>) {
  if (query.isPending) return <LoadingState layout={loadingLayout} count={loadingCount} />;
  if (query.isError) return <ErrorState message={query.error?.message} onRetry={() => void query.refetch()} />;
  if (!query.data || query.data.length === 0) {
    return <EmptyState icon={emptyIcon} title={emptyTitle} description={emptyDescription} />;
  }
  return <>{children(query.data)}</>;
}
