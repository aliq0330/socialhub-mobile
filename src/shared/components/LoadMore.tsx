import { useT } from '@/core/i18n';

import { Button } from './Button';

interface LoadMoreProps {
  query: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage(): unknown };
  compact?: boolean;
}

/** Under a list that is loaded a page at a time (`usePaged`): asks for the next one, and is not there when that was all. */
export function LoadMore({ query, compact }: LoadMoreProps) {
  const t = useT();
  if (!query.hasNextPage) return null;
  return <Button label={t('common.shared.loadMore')} variant="secondary" compact={compact} loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />;
}
