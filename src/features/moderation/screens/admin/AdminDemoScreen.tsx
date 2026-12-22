import { useT } from '@/core/i18n';
import { Button, ErrorState, LoadingState, Notice, Screen, Text } from '@/shared/components';
import { confirmAction } from '@/shared/utils/dialog';

import { AdminGate, StatGrid } from '../../components/AdminGate';
import { useDemoStatus, useSetDemo } from '../../hooks/useAdmin';

function Demo() {
  const t = useT();
  const q = useDemoStatus();
  const set = useSetDemo();
  if (q.isPending) return <Screen><LoadingState layout="list" count={3} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const d = q.data;
  const loaded = d.accounts > 0;
  const ask = (on: boolean) =>
    confirmAction({
      title: on ? t('moderation.admin.demo.reload') : t('moderation.admin.demo.remove'),
      message: on ? t('moderation.admin.demo.reloadText') : t('moderation.admin.demo.removeText'),
      confirmLabel: on ? t('moderation.admin.demo.reloadConfirm') : t('moderation.admin.demo.removeConfirm'),
      cancelLabel: t('common.shared.cancel'),
      destructive: true,
      onConfirm: () => set.mutate(on),
    });
  return (
    <Screen gap={12} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Notice tone={loaded ? 'info' : 'success'} message={loaded ? t('moderation.admin.demo.loaded') : t('moderation.admin.demo.none')} />
      {loaded ? (
        <StatGrid
          items={[
            { key: 'accounts', label: t('moderation.admin.demo.accounts'), value: d.accounts },
            { key: 'posts', label: t('moderation.admin.demo.posts'), value: d.posts },
            { key: 'comments', label: t('moderation.admin.demo.comments'), value: d.comments },
            { key: 'communities', label: t('moderation.admin.demo.communities'), value: d.communities },
            { key: 'events', label: t('moderation.admin.demo.events'), value: d.events },
          ]}
        />
      ) : null}
      {set.isError ? <Notice tone="error" message={set.error.message} /> : null}
      {loaded ? (
        <>
          <Button label={t('moderation.admin.demo.remove')} icon="trash" variant="danger" fullWidth loading={set.isPending && set.variables === false} disabled={set.isPending} onPress={() => ask(false)} />
          <Button label={t('moderation.admin.demo.reload')} icon="refresh" variant="secondary" fullWidth loading={set.isPending && set.variables === true} disabled={set.isPending} onPress={() => ask(true)} />
        </>
      ) : (
        <Button label={t('moderation.admin.demo.load')} icon="plus" fullWidth loading={set.isPending} onPress={() => set.mutate(true)} />
      )}
      <Text variant="caption" tone="secondary">{t('moderation.admin.demo.about')}</Text>
    </Screen>
  );
}

/** Sample accounts with their posts, communities and events: load them, load them again with fresh dates, or remove all of it. */
export function AdminDemoScreen() {
  return <AdminGate min="admin">{() => <Demo />}</AdminGate>;
}
