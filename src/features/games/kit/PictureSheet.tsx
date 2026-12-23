import { useState } from 'react';
import { ScrollView, useWindowDimensions } from 'react-native';

import { useT } from '@/core/i18n';
import { Button, ListRow, Sheet } from '@/shared/components';

import { PictureGroup } from './OptionsSheet';
import { useGameOptions, type OptionsHandle } from './useGameOptions';

const NOTHING_OWN = [] as const;

/** Picture settings (quality, sharpness, pictures a second) of a 3D game that has no settings page of the kit; kept like every game's options. */
export const usePictureOptions = (gameId: string): OptionsHandle => useGameOptions(gameId, NOTHING_OWN);

export function PictureSheet({ gameId, visible, onClose }: { gameId: string; visible: boolean; onClose: () => void }) {
  const t = useT();
  const { height } = useWindowDimensions();
  const handle = usePictureOptions(gameId);
  return (
    <Sheet visible={visible} title={t('arcade.kit.groupPicture')} onClose={onClose}>
      <ScrollView style={{ maxHeight: height * 0.7 }} contentContainerStyle={{ gap: 16, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <PictureGroup handle={handle} />
        <Button label={t('arcade.kit.reset')} variant="secondary" onPress={() => handle.set({ quality: 'auto', resolution: 'auto', fps: '60', showFps: false })} />
      </ScrollView>
    </Sheet>
  );
}

/** The row that opens them, for a list of a game's home page. */
export function PictureRow({ gameId }: { gameId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { options } = usePictureOptions(gameId);
  return (
    <>
      <ListRow icon="chevron-right" title={t('arcade.kit.groupPicture')} subtitle={t(`arcade.kit.quality_${options.quality}`)} onPress={() => setOpen(true)} />
      <PictureSheet gameId={gameId} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
