import { ACCESSORY_CATEGORIES, ItemBrowser, WornPieces } from '../components/ItemBrowser';
import { Group } from '../components/Controls';
import { StepScreen } from '../components/StepScreen';
import { WARDROBE_SLOTS } from '../domain/avatarLogic';
import { useT } from '@/core/i18n';

/** Screen 6 of 10: colours and accessories (hats, glasses, bags, jewellery) plus recolouring of everything worn. */
export function AvatarColorsScreen() {
  const t = useT();
  return (
    <StepScreen title={t('common.shared.coloursAccessories')} hint={t('avatar.avatarColorsScreen.addAccessoriesRecolourAnythingWearing')} next="/avatar/preview">
      <Group label={t('avatar.avatarColorsScreen.accessories')}>
        <ItemBrowser categoryIds={ACCESSORY_CATEGORIES} />
      </Group>
      <Group label={t('avatar.avatarColorsScreen.coloursWhatWear')}>
        <WornPieces slots={WARDROBE_SLOTS} />
      </Group>
    </StepScreen>
  );
}
