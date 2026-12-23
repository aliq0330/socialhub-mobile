import { useEffect, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { useT } from '@/core/i18n';
import { useMyCommunities } from '@/features/communities';
import { Button, Chip, Notice, Sheet, Text, TextField } from '@/shared/components';

import { MOST_FLOORS } from '../engine/buildings';
import type { BuildingActions } from '../hooks/useBuilding';
import { BuildingLooks } from './BuildingLooks';

export interface Founding {
  shape: number;
  colour: number;
  community: boolean;
}

/** I make an apartment building of my plot: its shape, colour and name, and whose it is. It already stands on the map behind the sheet. */
export function FoundSheet({ visible, look, communitiesOn, actions, onLook, onDone, onClose }: {
  visible: boolean;
  look: Founding;
  communitiesOn: boolean;
  actions: BuildingActions;
  onLook: (look: Founding) => void;
  onDone: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const { height } = useWindowDimensions();
  const [name, setName] = useState('');
  const [club, setClub] = useState<string | null>(null);
  const clubs = (useMyCommunities().data ?? []).filter((c) => c.myRole === 'owner' || c.myRole === 'admin');
  const { found } = actions;
  useEffect(() => {
    if (visible) return;
    setName('');
    setClub(null);
  }, [visible]);
  const typed = name.trim();
  const own = (id: string | null) => {
    setClub(id);
    onLook({ ...look, community: id !== null });
  };
  return (
    <Sheet visible={visible} title={t('map.building.make')} onClose={onClose} dim={false}>
      <ScrollView style={{ maxHeight: height * 0.34 }} contentContainerStyle={{ gap: 14, paddingBottom: 4 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text tone="secondary">{t('map.building.makeText', { most: MOST_FLOORS })}</Text>
        <BuildingLooks shape={look.shape} colour={look.colour} onChange={(c) => onLook({ ...look, ...c })} />
        <TextField label={t('map.building.name')} value={name} onChangeText={setName} maxLength={40} placeholder={t('map.building.namePlaceholder')} helper={t('map.building.nameNote')} returnKeyType="done" />
        {communitiesOn && clubs.length > 0 ? (
          <>
            <Text variant="captionStrong" tone="secondary">
              {t('map.building.whose')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Chip label={t('map.building.ours')} selected={club === null} onPress={() => own(null)} />
              {clubs.map((c) => (
                <Chip key={c.id} icon="people" label={c.name} selected={club === c.id} onPress={() => own(c.id)} />
              ))}
            </View>
            {club ? (
              <Text variant="caption" tone="secondary">
                {t('map.building.clubNote')}
              </Text>
            ) : null}
          </>
        ) : null}
        {found.error ? <Notice tone="error" message={found.error.message} /> : null}
      </ScrollView>
      <Button
        icon="building"
        label={t('map.building.makeYes')}
        loading={found.isPending}
        disabled={[...typed].length === 1}
        onPress={() => found.mutate({ draft: { name: typed || null, shape: look.shape, colour: look.colour }, community: club }, { onSuccess: onDone })}
      />
      <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
        {t('map.building.makeFree')}
      </Text>
    </Sheet>
  );
}
