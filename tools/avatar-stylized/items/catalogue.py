"""The wardrobe of each stylized body: few items, each made with care. Colours are tints of the baked detail maps:
`colors` are the choices offered (ids of the palette in the app), `trim` and `second` the fixed thread / accent colours.

Slots: top, bottom, shoes, hair, neck, ears, wrist, eyes, head. Hair is a slot of the Fizik tab; the others are the
Kıyafet tab's Üst, Alt, Ayakkabı, Takı (neck, ears, wrist) and Aksesuar (eyes, head)."""
from items import accessories as acc, cargo, garments, hair, shoes

TEE_COLORS = ['white', 'black', 'gray', 'navy', 'blue', 'red', 'green', 'yellow']
TEE_COLORS_F = ['white', 'pink', 'black', 'blue', 'purple', 'red', 'yellow', 'green']
SKIRT_COLORS = ['black', 'pink', 'beige', 'navy', 'red', 'white']
SHOE_COLORS = ['white', 'gray', 'black', 'red', 'blue', 'yellow', 'green', 'purple']
PANTS_COLORS = ['beige', 'khaki', 'black', 'navy', 'olive', 'gray']
METALS = ['gold', 'silver']
FRAME_COLORS = ['black', 'gunmetal', 'brown', 'gold']
FRAME_COLORS_F = ['black', 'pink', 'gold', 'white', 'red']
CAP_COLORS = ['black', 'red', 'navy', 'white', 'olive', 'khaki']
STRAP_COLORS = ['black', 'brown', 'navy']


def _acc(item_id, slot, build, texels, colors, default, roughness, metalness=0.0, trim='auto', second='auto', tex=512):
    return {'id': item_id, 'slot': slot, 'kind': item_id, 'colors': colors, 'default': default, 'trim': trim, 'second': second,
            'roughness': roughness, 'metalness': metalness, 'build': build, 'texels': texels, 'tex': tex}


HAIR_COLORS = ['hair_brown', 'hair_black', 'hair_blonde', 'hair_ginger', 'hair_gray', 'hair_purple', 'hair_pink']


def _hair(sex, item_id, default, trim='auto'):
    return {'id': item_id, 'slot': 'hair', 'kind': item_id, 'colors': HAIR_COLORS, 'default': default, 'trim': trim, 'second': 'auto',
            'roughness': 0.62, 'build': lambda body: hair.build(body, sex, item_id), 'texels': hair.texels(item_id)}


def _tee(sex):
    def b(body):
        garments.set_joints(body)
        return garments.build_tee(body, sex)
    return b


def _tee_tex(sex):
    return garments.tee_texels(sex)


def _shoes(sex):
    return lambda body: shoes.build(body, sex)


def _cargo(variant):
    return lambda body: cargo.build(body, variant)


def _cargo_tex(variant):
    return lambda tx: cargo.texels(tx, cargo.LEN[variant], variant)


ITEMS = {
    'male': [
        {'id': 'cargo_pants', 'slot': 'bottom', 'kind': 'cargoPants', 'colors': PANTS_COLORS, 'default': 'beige',
         'trim': 'auto', 'second': 'gunmetal', 'roughness': 0.95, 'build': _cargo('pants'), 'texels': _cargo_tex('pants'), 'tex': 2048},
        {'id': 'cargo_shorts', 'slot': 'bottom', 'kind': 'cargoShorts', 'colors': PANTS_COLORS, 'default': 'khaki',
         'trim': 'auto', 'second': 'gunmetal', 'roughness': 0.95, 'build': _cargo('shorts'), 'texels': _cargo_tex('shorts'), 'tex': 1024},
        {'id': 'tee', 'slot': 'top', 'kind': 'tee', 'colors': TEE_COLORS, 'default': 'white', 'trim': 'auto', 'second': 'auto',
         'roughness': 0.92, 'build': _tee('male'), 'texels': _tee_tex('male'), 'weight_smooth': 6},
        {'id': 'sneakers', 'slot': 'shoes', 'kind': 'sneakers', 'colors': SHOE_COLORS, 'default': 'gray', 'trim': 'white', 'second': 'sole',
         'roughness': 0.7, 'build': _shoes('male'), 'texels': shoes.texels('male'), 'weight_smooth': 2},
        _hair('male', 'hair_short', 'hair_brown'),
        _hair('male', 'hair_messy', 'hair_black'),
        _hair('male', 'hair_swept', 'hair_brown'),
        _acc('chain', 'neck', lambda b: acc.build_chain(b, 'male'), acc.chain_texels('male'), METALS, 'silver', 0.32, 0.55),
        _acc('watch', 'wrist', lambda b: acc.build_watch(b, 'male'), acc.watch_texels, STRAP_COLORS, 'black', 0.5, 0.0,
             trim='silver', second='white'),
        _acc('glasses', 'eyes', lambda b: acc.build_glasses(b, 'male', 'rect', False), acc.glasses_texels, FRAME_COLORS, 'black', 0.4),
        _acc('sunglasses', 'eyes', lambda b: acc.build_glasses(b, 'male', 'aviator', True), acc.glasses_texels, ['gold', 'silver', 'black'],
             'gold', 0.3, 0.45, second='lens'),
        _acc('cap', 'head', lambda b: acc.build_cap(b, 'male'), acc.cap_texels, CAP_COLORS, 'black', 0.9, tex=1024),
    ],
    'female': [
        {'id': 'tee', 'slot': 'top', 'kind': 'tee', 'colors': TEE_COLORS_F, 'default': 'pink', 'trim': 'auto', 'second': 'auto',
         'roughness': 0.92, 'build': _tee('female'), 'texels': _tee_tex('female'), 'weight_smooth': 6},
        {'id': 'skirt', 'slot': 'bottom', 'kind': 'skirt', 'colors': SKIRT_COLORS, 'default': 'black', 'trim': 'auto', 'second': 'auto',
         'roughness': 0.9, 'build': garments.build_skirt, 'texels': garments.skirt_texels},
        {'id': 'sneakers', 'slot': 'shoes', 'kind': 'sneakers', 'colors': SHOE_COLORS, 'default': 'white', 'trim': 'pink', 'second': 'sole',
         'roughness': 0.7, 'build': _shoes('female'), 'texels': shoes.texels('female'), 'weight_smooth': 2},
        _hair('female', 'hair_long', 'hair_blonde'),
        _hair('female', 'hair_bob', 'hair_brown'),
        _hair('female', 'hair_bun', 'hair_black', trim='dgray'),
        _acc('pendant', 'neck', lambda b: acc.build_chain(b, 'female'), acc.chain_texels('female'), METALS, 'gold', 0.3, 0.55),
        _acc('hoops', 'ears', lambda b: acc.build_hoops(b, 'female'), acc.metal_texels(), METALS, 'gold', 0.28, 0.55),
        _acc('bangle', 'wrist', lambda b: acc.build_bangle(b, 'female'), acc.metal_texels(), METALS, 'gold', 0.28, 0.55),
        _acc('glasses', 'eyes', lambda b: acc.build_glasses(b, 'female', 'round', False), acc.glasses_texels, FRAME_COLORS_F, 'gold', 0.4),
        _acc('sunglasses', 'eyes', lambda b: acc.build_glasses(b, 'female', 'cat', True), acc.glasses_texels, FRAME_COLORS_F,
             'black', 0.3, second='lens'),
    ],
}
