import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { formatDateTime, useT } from '@/core/i18n';
import { Button, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Sheet, TextField } from '@/shared/components';

import type { HomeDoc } from '../engine/types';
import type { HomeService, HomeSession, HomeVersion } from '../services';

/** Keeps the home as it is now under a name, and goes back to an earlier one. */
export function VersionsSheet({ visible, service, session, onClose, onOpen }: { visible: boolean; service: HomeService; session: HomeSession; onClose: () => void; onOpen: (doc: HomeDoc) => void }) {
  const t = useT();
  const [list, setList] = useState<HomeVersion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const read = async () => {
    setError(null);
    const r = await service.versions();
    if (r.ok) setList(r.value);
    else setError(r.message);
  };
  useEffect(() => {
    if (visible) void read();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read again each time it opens
  }, [visible]);
  return (
    <Sheet visible={visible} title={t('homes.versions.title')} onClose={onClose} scroll>
      <TextField label={t('homes.versions.name')} value={label} onChangeText={setLabel} maxLength={40} />
      <Button
        label={t('homes.versions.keep')}
        icon="save"
        loading={busy}
        disabled={!label.trim()}
        onPress={async () => {
          setBusy(true);
          const ok = await session.save({ label: label.trim() });
          setBusy(false);
          if (!ok) return setError(session.get().problem ?? t('homes.save.failed'));
          setLabel('');
          await read();
        }}
      />
      {error ? (
        <ErrorState message={error} onRetry={() => void read()} />
      ) : !list ? (
        <LoadingState layout="list" count={2} />
      ) : list.length === 0 ? (
        <EmptyState icon="clock" title={t('homes.versions.none')} description={t('homes.versions.noneNote')} />
      ) : (
        <View>
          <ListGroup>
            {list.map((v) => (
              <ListRow
                key={v.id}
                icon={v.label ? 'save' : 'clock'}
                title={v.label ?? t('homes.versions.auto')}
                subtitle={`${formatDateTime(v.at)} · ${t('homes.hub.things', { count: v.items })}`}
                onPress={async () => {
                  const r = await service.version(v.id);
                  if (!r.ok) return setError(r.message);
                  onClose();
                  onOpen(r.value);
                }}
              />
            ))}
          </ListGroup>
        </View>
      )}
    </Sheet>
  );
}
