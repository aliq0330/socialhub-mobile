import type { AvatarCatalog, CategoryDef, ColorOption, Option, OutfitCategoryId, OutfitItem, SlotId } from '../domain/types.ts';

const M = ['masculine'] as const;
const F = ['feminine'] as const;

const opt = (id: string, label: string, characterTypes?: readonly string[]): Option =>
  characterTypes ? { id, label, characterTypes } : { id, label };
const col = (id: string, label: string, hex: string): ColorOption => ({ id, label, hex });

const item = (
  id: string,
  name: string,
  category: OutfitCategoryId,
  slot: SlotId,
  art: string,
  palette = 'clothing',
  characterTypes?: readonly string[],
): OutfitItem => (characterTypes ? { id, name, category, slot, art, palette, characterTypes } : { id, name, category, slot, art, palette });

const cat = (id: OutfitCategoryId, label: string, icon: string): CategoryDef => ({ id, label, icon });

const clothing = [
  col('white', 'White', '#F3F4F6'),
  col('black', 'Black', '#1F2430'),
  col('gray', 'Gray', '#8A94A6'),
  col('navy', 'Navy', '#25396F'),
  col('blue', 'Blue', '#3B82F6'),
  col('teal', 'Teal', '#14B8A6'),
  col('green', 'Green', '#22A06B'),
  col('yellow', 'Yellow', '#F5C542'),
  col('orange', 'Orange', '#F28C28'),
  col('red', 'Red', '#E5484D'),
  col('pink', 'Pink', '#EC6FA5'),
  col('purple', 'Purple', '#8B5CF6'),
  col('brown', 'Brown', '#8B5E3C'),
  col('beige', 'Beige', '#D9C3A0'),
];

/** The built-in catalogue (asset version 1). Data only: art is drawn by the active renderer. */
export const AVATAR_CATALOG: AvatarCatalog = {
  version: '1',
  characterTypes: [
    {
      id: 'masculine',
      label: 'Masculine',
      bodyModelId: 'body.masculine.v1',
      defaults: {
        skin: { tone: 'tone3' },
        body: { build: 'average', height: 1, head: 1, shoulders: 1 },
        face: { shape: 'oval', eyeShape: 'almond', eyeColor: 'brown', brow: 'straight', nose: 'straight', lips: 'medium', chin: 'square' },
        hair: { style: 'short', color: 'brown' },
        facialHair: { style: 'none', color: 'brown' },
        outfit: { top: { itemId: 'top.tee', colorId: 'blue' }, bottom: { itemId: 'bottom.jeans', colorId: 'navy' }, shoes: { itemId: 'shoes.sneakers', colorId: 'white' } },
      },
    },
    {
      id: 'feminine',
      label: 'Feminine',
      bodyModelId: 'body.feminine.v1',
      defaults: {
        skin: { tone: 'tone3' },
        body: { build: 'average', height: 1, head: 1, shoulders: 1 },
        face: { shape: 'heart', eyeShape: 'almond', eyeColor: 'brown', brow: 'arched', nose: 'small', lips: 'full', chin: 'round' },
        hair: { style: 'long', color: 'darkbrown' },
        facialHair: { style: 'none', color: 'darkbrown' },
        outfit: { top: { itemId: 'top.blouse', colorId: 'pink' }, bottom: { itemId: 'bottom.jeans', colorId: 'blue' }, shoes: { itemId: 'shoes.sneakers', colorId: 'white' } },
      },
    },
  ],
  skinTones: [
    col('tone1', 'Porcelain', '#F6DCC8'),
    col('tone2', 'Light', '#EFC9A5'),
    col('tone3', 'Medium', '#D9A877'),
    col('tone4', 'Tan', '#B9814F'),
    col('tone5', 'Brown', '#8E5B38'),
    col('tone6', 'Deep brown', '#6B4228'),
    col('tone7', 'Espresso', '#4A2D1C'),
    col('tone8', 'Olive', '#C79A62'),
  ],
  eyeColors: [
    col('brown', 'Brown', '#5B3A21'),
    col('hazel', 'Hazel', '#8C6D2F'),
    col('green', 'Green', '#3E8E5A'),
    col('blue', 'Blue', '#3A74C2'),
    col('gray', 'Gray', '#7C8794'),
    col('amber', 'Amber', '#B9772C'),
  ],
  hairColors: [
    col('black', 'Black', '#16161A'),
    col('darkbrown', 'Dark brown', '#3A2619'),
    col('brown', 'Brown', '#6A4528'),
    col('auburn', 'Auburn', '#8E3B22'),
    col('blonde', 'Blonde', '#D6B25A'),
    col('platinum', 'Platinum', '#E6E1D3'),
    col('gray', 'Gray', '#9CA3AF'),
    col('red', 'Red', '#C2412D'),
    col('blue', 'Blue', '#3B6FE0'),
    col('pink', 'Pink', '#E86AA6'),
    col('purple', 'Purple', '#7C4DDB'),
  ],
  palettes: {
    clothing,
    neutrals: [col('black', 'Black', '#1F2430'), col('gray', 'Gray', '#8A94A6'), col('brown', 'Brown', '#6B4A33'), col('beige', 'Beige', '#D9C3A0'), col('white', 'White', '#F3F4F6'), col('navy', 'Navy', '#25396F')],
    metals: [col('gold', 'Gold', '#E3B341'), col('silver', 'Silver', '#C5CCD6'), col('rose', 'Rose gold', '#D9917A'), col('black', 'Black', '#2A2E38')],
    formal: [col('black', 'Black', '#1F2430'), col('charcoal', 'Charcoal', '#3F4654'), col('navy', 'Navy', '#25396F'), col('burgundy', 'Burgundy', '#7B2038'), col('gray', 'Gray', '#8A94A6'), col('beige', 'Beige', '#D9C3A0')],
    bridal: [col('white', 'White', '#F8F7F4'), col('ivory', 'Ivory', '#F1E8D3'), col('champagne', 'Champagne', '#E5CFA7'), col('blush', 'Blush', '#F2C9CC')],
    lenses: [col('clear', 'Clear', '#D8ECF5'), col('smoke', 'Smoke', '#3A3F4A'), col('amber', 'Amber', '#D9A441'), col('rose', 'Rose', '#E58BA8'), col('mirror', 'Mirror', '#A9B8C9')],
  },
  builds: [opt('slim', 'Slim'), opt('average', 'Average'), opt('athletic', 'Athletic'), opt('broad', 'Broad', M), opt('curvy', 'Curvy', F)],
  faceShapes: [opt('oval', 'Oval'), opt('round', 'Round'), opt('square', 'Square'), opt('heart', 'Heart'), opt('long', 'Long')],
  eyeShapes: [opt('almond', 'Almond'), opt('round', 'Round'), opt('narrow', 'Narrow'), opt('wide', 'Wide'), opt('sleepy', 'Sleepy')],
  brows: [opt('soft', 'Soft'), opt('straight', 'Straight'), opt('arched', 'Arched'), opt('thick', 'Thick'), opt('thin', 'Thin')],
  noses: [opt('small', 'Small'), opt('button', 'Button'), opt('straight', 'Straight'), opt('broad', 'Broad'), opt('pointed', 'Pointed')],
  lips: [opt('thin', 'Thin'), opt('medium', 'Medium'), opt('full', 'Full'), opt('wide', 'Wide')],
  chins: [opt('round', 'Round'), opt('pointed', 'Pointed'), opt('square', 'Square'), opt('soft', 'Soft')],
  hairStyles: [
    opt('bald', 'Bald', M),
    opt('buzz', 'Buzz cut', M),
    opt('short', 'Short', M),
    opt('quiff', 'Quiff', M),
    opt('wavy', 'Wavy', M),
    opt('slick', 'Slicked back', M),
    opt('long', 'Long', F),
    opt('bob', 'Bob', F),
    opt('ponytail', 'Ponytail', F),
    opt('bun', 'Bun', F),
    opt('pixie', 'Pixie', F),
    opt('braids', 'Braids', F),
    opt('curly', 'Curly'),
    opt('afro', 'Afro'),
  ],
  facialHairStyles: [opt('none', 'None'), opt('stubble', 'Stubble', M), opt('mustache', 'Mustache', M), opt('goatee', 'Goatee', M), opt('beard', 'Full beard', M)],
  categories: [
    cat('top', 'Tops', 'shirt-outline'),
    cat('bottom', 'Bottoms', 'walk-outline'),
    cat('shoes', 'Shoes', 'footsteps-outline'),
    cat('outerwear', 'Outerwear', 'snow-outline'),
    cat('suit', 'Suits', 'briefcase-outline'),
    cat('dress', 'Dresses', 'flower-outline'),
    cat('wedding_dress', 'Wedding', 'heart-outline'),
    cat('sportswear', 'Sportswear', 'fitness-outline'),
    cat('casualwear', 'Casual', 'cafe-outline'),
    cat('hat', 'Hats', 'ribbon-outline'),
    cat('glasses', 'Glasses', 'glasses-outline'),
    cat('bag', 'Bags', 'bag-handle-outline'),
    cat('jewelry', 'Jewelry', 'diamond-outline'),
    cat('accessory', 'Accessories', 'sparkles-outline'),
  ],
  items: [
    // tops
    item('top.tee', 'T-shirt', 'top', 'top', 'tee'),
    item('top.tank', 'Tank top', 'top', 'top', 'tank'),
    item('top.shirt', 'Button shirt', 'top', 'top', 'shirt'),
    item('top.hoodie', 'Hoodie', 'top', 'top', 'hoodie'),
    item('top.sweater', 'Sweater', 'top', 'top', 'sweater'),
    item('top.blouse', 'Blouse', 'top', 'top', 'blouse', 'clothing', F),
    item('top.crop', 'Crop top', 'top', 'top', 'crop', 'clothing', F),
    // bottoms
    item('bottom.jeans', 'Jeans', 'bottom', 'bottom', 'pants'),
    item('bottom.chinos', 'Chinos', 'bottom', 'bottom', 'pants', 'neutrals'),
    item('bottom.shorts', 'Shorts', 'bottom', 'bottom', 'shorts'),
    item('bottom.skirt', 'Skirt', 'bottom', 'bottom', 'skirt', 'clothing', F),
    item('bottom.pleated', 'Pleated skirt', 'bottom', 'bottom', 'skirt', 'neutrals', F),
    // shoes
    item('shoes.sneakers', 'Sneakers', 'shoes', 'shoes', 'sneakers'),
    item('shoes.boots', 'Boots', 'shoes', 'shoes', 'boots', 'neutrals'),
    item('shoes.loafers', 'Loafers', 'shoes', 'shoes', 'loafers', 'neutrals'),
    item('shoes.heels', 'Heels', 'shoes', 'shoes', 'heels', 'clothing', F),
    item('shoes.sandals', 'Sandals', 'shoes', 'shoes', 'sandals', 'neutrals'),
    // outerwear
    item('outer.jacket', 'Jacket', 'outerwear', 'outerwear', 'jacket'),
    item('outer.denim', 'Denim jacket', 'outerwear', 'outerwear', 'jacket', 'clothing'),
    item('outer.coat', 'Long coat', 'outerwear', 'outerwear', 'coat', 'neutrals'),
    item('outer.blazer', 'Blazer', 'outerwear', 'outerwear', 'blazer', 'formal'),
    // suits, dresses, wedding
    item('suit.classic', 'Classic suit', 'suit', 'fullBody', 'suit', 'formal'),
    item('suit.tux', 'Tuxedo', 'suit', 'fullBody', 'suit', 'formal', M),
    item('suit.pant', 'Pant suit', 'suit', 'fullBody', 'suit', 'formal', F),
    item('dress.sun', 'Sundress', 'dress', 'fullBody', 'sundress', 'clothing', F),
    item('dress.evening', 'Evening dress', 'dress', 'fullBody', 'gown', 'formal', F),
    item('dress.cocktail', 'Cocktail dress', 'dress', 'fullBody', 'sundress', 'formal', F),
    item('wedding.gown', 'Wedding gown', 'wedding_dress', 'fullBody', 'wedding', 'bridal', F),
    item('wedding.ballgown', 'Ball gown', 'wedding_dress', 'fullBody', 'wedding', 'bridal', F),
    item('wedding.groom', 'Groom suit', 'wedding_dress', 'fullBody', 'suit', 'bridal', M),
    // sportswear (own slot per piece, so it mixes with everything else)
    item('sport.top', 'Sport top', 'sportswear', 'top', 'sporttop'),
    item('sport.shorts', 'Sport shorts', 'sportswear', 'bottom', 'shorts'),
    item('sport.leggings', 'Leggings', 'sportswear', 'bottom', 'leggings'),
    item('sport.runners', 'Running shoes', 'sportswear', 'shoes', 'sneakers'),
    // casualwear
    item('casual.polo', 'Polo', 'casualwear', 'top', 'tee', 'neutrals'),
    item('casual.cardigan', 'Cardigan', 'casualwear', 'outerwear', 'jacket', 'neutrals'),
    item('casual.cargo', 'Cargo pants', 'casualwear', 'bottom', 'pants', 'neutrals'),
    item('casual.slides', 'Slides', 'casualwear', 'shoes', 'sandals', 'neutrals'),
    // hats
    item('hat.cap', 'Cap', 'hat', 'hat', 'cap'),
    item('hat.beanie', 'Beanie', 'hat', 'hat', 'beanie'),
    item('hat.sun', 'Sun hat', 'hat', 'hat', 'sunhat', 'neutrals'),
    // glasses
    item('glasses.round', 'Round glasses', 'glasses', 'glasses', 'glassesRound', 'lenses'),
    item('glasses.square', 'Square glasses', 'glasses', 'glasses', 'glassesSquare', 'lenses'),
    item('glasses.sun', 'Sunglasses', 'glasses', 'glasses', 'sunglasses', 'lenses'),
    // bags
    item('bag.backpack', 'Backpack', 'bag', 'bag', 'backpack'),
    item('bag.shoulder', 'Shoulder bag', 'bag', 'bag', 'shoulderBag', 'neutrals'),
    item('bag.tote', 'Tote', 'bag', 'bag', 'tote'),
    // jewelry
    item('jewel.necklace', 'Necklace', 'jewelry', 'jewelry', 'necklace', 'metals'),
    item('jewel.earrings', 'Earrings', 'jewelry', 'jewelry', 'earrings', 'metals'),
    // other accessories
    item('acc.scarf', 'Scarf', 'accessory', 'accessory', 'scarf'),
    item('acc.headphones', 'Headphones', 'accessory', 'accessory', 'headphones'),
    item('acc.bowtie', 'Bow tie', 'accessory', 'accessory', 'bowtie', 'formal', M),
  ],
};
