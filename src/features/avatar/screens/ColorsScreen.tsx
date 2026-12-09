import { ACCESSORY_CATEGORIES, ItemBrowser, WornPieces } from '../components/ItemBrowser';
import { Group } from '../components/Controls';
import { StepScreen } from '../components/StepScreen';
import { WARDROBE_SLOTS } from '../domain/avatarLogic';

/** Screen 6 of 10: colours and accessories (hats, glasses, bags, jewellery) plus recolouring of everything worn. */
export function AvatarColorsScreen() {
  return (
    <StepScreen title="Colours & accessories" hint="Add accessories and recolour anything you are wearing." next="/avatar/preview">
      <Group label="Accessories">
        <ItemBrowser categoryIds={ACCESSORY_CATEGORIES} />
      </Group>
      <Group label="Colours of what you wear">
        <WornPieces slots={WARDROBE_SLOTS} />
      </Group>
    </StepScreen>
  );
}
