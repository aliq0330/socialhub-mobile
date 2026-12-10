"""The bake recipe: which MakeHuman (CC0, via Ara 3D Gen) setting each SocialHub morph target comes from, and which wardrobe
items, textures and clips are exported. Every morph listed here becomes a real glTF morph target in the baked base model.

Morph kinds
  bipolar  -> two targets `<id>+` (setting at +1) and `<id>-` (setting at -1); the app slider runs -1..1.
  unipolar -> one target `<id>+`; the slider runs 0..1.
  macro    -> MakeHuman macro (weight, muscle, height, ...): `<id>+` = macro at `hi`, `<id>-` = macro at `lo`, base at 0.5.
"""

# (id, kind, source, sexes) ; source: modifier name(s) or macro name
M = 'male'
F = 'female'
BOTH = (M, F)

MACROS = [
    ('weight', 'weight', 0.0, 1.0, BOTH),
    ('muscle', 'muscle', 0.0, 1.0, BOTH),
    ('height', 'height', 0.0, 1.0, BOTH),
    ('proportions', 'proportions', 0.0, 1.0, BOTH),
    ('breastSize', 'breastSize', 0.0, 1.0, (F,)),
    ('breastFirmness', 'breastFirmness', 0.0, 1.0, (F,)),
    # visual age: ageYears 18 (minus) .. 25 (base) .. 70 (plus); handled as ageYears in prepare
    ('age', 'ageYears', 18.0, 70.0, BOTH),
]

BIPOLAR = [
    # body
    ('torsoWidth', ['torso/torso-scale-horiz'], BOTH),
    ('torsoDepth', ['torso/torso-scale-depth'], BOTH),
    ('torsoLength', ['torso/torso-scale-vert'], BOTH),
    ('vShape', ['torso/torso-vshape'], BOTH),
    ('pectoral', ['torso/torso-muscle-pectoral'], BOTH),
    ('backMuscle', ['torso/torso-muscle-dorsi'], BOTH),
    ('shoulderMuscle', ['armslegs/upperarm-shoulder-muscle'], BOTH),
    ('belly', ['stomach/stomach-pregnant'], BOTH),
    ('abs', ['stomach/stomach-tone'], BOTH),
    ('hipWidth', ['hip/hip-scale-horiz'], BOTH),
    ('hipDepth', ['hip/hip-scale-depth'], BOTH),
    ('waistHeight', ['hip/hip-waist'], BOTH),
    ('buttocks', ['buttocks/buttocks-volume'], BOTH),
    ('upperArmFat', ['armslegs/upperarm-fat'], BOTH),
    ('upperArmMuscle', ['armslegs/upperarm-muscle'], BOTH),
    ('forearmFat', ['armslegs/lowerarm-fat'], BOTH),
    ('forearmMuscle', ['armslegs/lowerarm-muscle'], BOTH),
    ('upperArmLength', ['armslegs/upperarm-scale-horiz'], BOTH),
    ('forearmLength', ['armslegs/lowerarm-scale-horiz'], BOTH),
    ('thighFat', ['armslegs/upperleg-fat'], BOTH),
    ('thighMuscle', ['armslegs/upperleg-muscle'], BOTH),
    ('calfFat', ['armslegs/lowerleg-fat'], BOTH),
    ('calfMuscle', ['armslegs/lowerleg-muscle'], BOTH),
    ('upperLegLength', ['armslegs/upperlegs-height'], BOTH),
    ('lowerLegLength', ['armslegs/lowerlegs-height'], BOTH),
    ('neckThickness', ['neck/neck-scale-horiz'], BOTH),
    ('neckLength', ['neck/neck-scale-vert'], BOTH),
    ('headSize', ['head/head-scale-horiz', 'head/head-scale-vert', 'head/head-scale-depth'], BOTH),
    ('handSize', ['armslegs/hand-scale'], BOTH),
    ('footSize', ['armslegs/foot-scale'], BOTH),
    ('breastSpacing', ['breast/breast-dist'], (F,)),
    ('breastShape', ['breast/breast-point'], (F,)),
    ('breastHeight', ['breast/breast-trans'], (F,)),
    ('breastLift', ['breast/breast-volume-vert'], (F,)),
    # face: overall
    ('faceWidth', ['head/head-scale-horiz'], BOTH),
    ('faceLength', ['head/head-scale-vert'], BOTH),
    ('faceFat', ['head/head-fat'], BOTH),
    # forehead
    ('foreheadHeight', ['forehead/forehead-scale-vert'], BOTH),
    ('foreheadProminence', ['forehead/forehead-trans'], BOTH),
    ('foreheadSlope', ['forehead/forehead-nubian'], BOTH),
    ('templeWidth', ['forehead/forehead-temple'], BOTH),
    # jaw and chin
    ('chinWidth', ['chin/chin-width'], BOTH),
    ('chinLength', ['chin/chin-height'], BOTH),
    ('chinProminence', ['chin/chin-prominent'], BOTH),
    ('jawAngle', ['chin/chin-bones'], BOTH),
    ('jawProtrusion', ['chin/chin-prognathism'], BOTH),
    ('underChin', ['chin/chin-jaw-drop'], BOTH),
    ('chinCleft', ['chin/chin-cleft'], BOTH),
    # cheeks
    ('cheekboneProminence', ['cheek/cheek-bones'], BOTH),
    ('cheekboneHeight', ['cheek/cheek-trans'], BOTH),
    ('cheekFullness', ['cheek/cheek-volume'], BOTH),
    ('cheekInner', ['cheek/cheek-inner'], BOTH),
    # eyes
    ('eyeSize', ['eyes/eye-scale'], BOTH),
    ('eyeSpacing', ['eyes/eye-trans'], BOTH),
    ('eyeOpening', ['eyes/eye-height2'], BOTH),
    ('upperLidHeight', ['eyes/eye-height1'], BOTH),
    ('lowerLidHeight', ['eyes/eye-height3'], BOTH),
    ('upperLidFold', ['eyes/eye-eyefold'], BOTH),
    ('lidFoldAngle', ['eyes/eye-eyefold-angle'], BOTH),
    ('lowerLidBag', ['eyes/eye-bag'], BOTH),
    ('eyeOuterCornerHeight', ['eyes/eye-corner1'], BOTH),
    ('eyeInnerCornerHeight', ['eyes/eye-corner2'], BOTH),
    ('eyeOuterCornerPosition', ['eyes/eye-push1'], BOTH),
    ('eyeInnerCornerPosition', ['eyes/eye-push2'], BOTH),
    ('epicanthus', ['eyes/eye-epicanthus'], BOTH),
    # eyebrows (brow geometry: the brow mesh follows the skin)
    ('browHeight', ['eyebrows/eyebrows-trans:down|up'], BOTH),
    ('browAngle', ['eyebrows/eyebrows-angle'], BOTH),
    ('browRidge', ['eyebrows/eyebrows-trans'], BOTH),
    # nose
    ('noseLength', ['nose/nose-scale-vert'], BOTH),
    ('noseWidth', ['nose/nose-scale-horiz'], BOTH),
    ('noseProjection', ['nose/nose-scale-depth'], BOTH),
    ('nosePosition', ['nose/nose-trans'], BOTH),
    ('noseBridgeWidth', ['nose/nose-width1'], BOTH),
    ('noseMidWidth', ['nose/nose-width2'], BOTH),
    ('noseBaseWidth', ['nose/nose-width3'], BOTH),
    ('noseHump', ['nose/nose-hump'], BOTH),
    ('noseCurve', ['nose/nose-curve'], BOTH),
    ('noseGreek', ['nose/nose-greek'], BOTH),
    ('noseTipWidth', ['nose/nose-point-width'], BOTH),
    ('noseTipHeight', ['nose/nose-point'], BOTH),
    ('noseTipAngle', ['nose/nose-septumangle'], BOTH),
    ('nostrilWidth', ['nose/nose-nostrils-width'], BOTH),
    ('nostrilAngle', ['nose/nose-nostrils-angle'], BOTH),
    ('nostrilFlare', ['nose/nose-flaring'], BOTH),
    ('noseRoot', ['nose/nose-base'], BOTH),
    ('noseVolume', ['nose/nose-volume'], BOTH),
    # mouth
    ('mouthWidth', ['mouth/mouth-scale-horiz'], BOTH),
    ('mouthHeight', ['mouth/mouth-scale-vert'], BOTH),
    ('upperLipVolume', ['mouth/mouth-upperlip-volume'], BOTH),
    ('lowerLipVolume', ['mouth/mouth-lowerlip-volume'], BOTH),
    ('upperLipHeight', ['mouth/mouth-upperlip-height'], BOTH),
    ('lowerLipHeight', ['mouth/mouth-lowerlip-height'], BOTH),
    ('mouthCorners', ['mouth/mouth-angles'], BOTH),
    ('mouthPosition', ['mouth/mouth-trans:down|up'], BOTH),
    ('mouthProtrusion', ['mouth/mouth-trans:backward|forward'], BOTH),
    ('philtrum', ['mouth/mouth-philtrum-volume'], BOTH),
    ('cupidsBow', ['mouth/mouth-cupidsbow'], BOTH),
    ('dimples', ['mouth/mouth-dimples'], BOTH),
    # ears
    ('earSize', ['ears/ear-scale'], BOTH),
    ('earHeight', ['ears/ear-scale-vert'], BOTH),
    ('earWidth', ['ears/ear-scale-depth'], BOTH),
    ('earProtrusion', ['ears/ear-flap'], BOTH),
    ('earAngle', ['ears/ear-rot'], BOTH),
    ('earLobe', ['ears/ear-lobe'], BOTH),
    ('earShape', ['ears/ear-shape'], BOTH),
    ('earPosition', ['ears/ear-trans'], BOTH),
]

UNIPOLAR = [
    ('faceOval', ['head/head-oval'], BOTH),
    ('faceRound', ['head/head-round'], BOTH),
    ('faceSquare', ['head/head-square'], BOTH),
    ('faceRectangular', ['head/head-rectangular'], BOTH),
    ('faceTriangular', ['head/head-triangular'], BOTH),
    ('faceHeart', ['head/head-invertedtriangular'], BOTH),
    ('faceDiamond', ['head/head-diamond'], BOTH),
]

# Wardrobe: (item id, slot, ara param, ara value, sexes). Slots: hair, beard, top, outer, bottom, fullBody, shoes, hat,
# glasses, necklace, wrist, ring, earrings.
ITEMS = [
    # hair
    ('hair_short01', 'hair', 'hair', 'short01', BOTH), ('hair_short02', 'hair', 'hair', 'short02', BOTH),
    ('hair_short03', 'hair', 'hair', 'short03', BOTH), ('hair_short04', 'hair', 'hair', 'short04', BOTH),
    ('hair_buzz', 'hair', 'hair', 'buzz', BOTH), ('hair_mohawk', 'hair', 'hair', 'mohawk', BOTH),
    ('hair_cornrows', 'hair', 'hair', 'cornrows', BOTH), ('hair_afro', 'hair', 'hair', 'afro01', BOTH),
    ('hair_long', 'hair', 'hair', 'long01', BOTH), ('hair_ponytail', 'hair', 'hair', 'ponytail01', BOTH),
    ('hair_bob', 'hair', 'hair', 'bob01', BOTH), ('hair_bob2', 'hair', 'hair', 'bob02', BOTH),
    ('hair_braid', 'hair', 'hair', 'braid01', BOTH), ('hair_bun', 'hair', 'hair', 'rehmanpolanski_hair_bun_brown', BOTH),
    ('hair_bob_bangs', 'hair', 'hair', 'toigo_blunt_bob_with_bangs', BOTH), ('hair_inverted_bob', 'hair', 'hair', 'toigo_inverted_bob', BOTH),
    ('hair_french_braid', 'hair', 'hair', 'elvs_french_braid_variation', BOTH),
    # left out for the phone budget: box_braids (~33k triangles)
    # facial hair
    ('beard_mustache', 'beard', 'facialHair', 'mustache', (M,)),
    ('beard_mustache_stubble', 'beard', 'facialHair', 'mustache_stubble', (M,)), ('beard_goatee', 'beard', 'facialHair', 'goatee', (M,)),
    ('beard_full', 'beard', 'facialHair', 'full_beard', (M,)),
    # left out for the phone budget: short_beard (~62k triangles), long_beard (~137k triangles). `stubble` is a skin
    # texture overlay in Ara, not geometry, so it is not a wardrobe item here.
    # tops
    ('top_tee', 'top', 'top', 'oversized_tee', BOTH), ('top_shirt', 'top', 'top', 'camp_shirt', BOTH),
    ('top_short_shirt', 'top', 'top', 'tropical_short_shirt', BOTH), ('top_dress_shirt', 'top', 'top', 'suit_shirt_tie', BOTH),
    ('top_tank', 'top', 'top', 'tank_top', BOTH), ('top_blouse', 'top', 'top', 'silk_blouse', (F,)),
    ('top_peplum', 'top', 'top', 'peplum_top', (F,)), ('top_lace', 'top', 'top', 'lace_top', (F,)),
    # outerwear
    ('outer_blazer', 'outer', 'jacket', 'suit_jacket', BOTH), ('outer_overcoat', 'outer', 'jacket', 'overcoat', BOTH),
    ('outer_racing', 'outer', 'jacket', 'racing_jacket', BOTH), ('outer_vest', 'outer', 'jacket', 'biker_vest', BOTH),
    # bottoms
    ('bottom_trousers', 'bottom', 'bottom', 'trousers', BOTH), ('bottom_jeans', 'bottom', 'bottom', 'baggy_jeans', BOTH),
    ('bottom_cargo', 'bottom', 'bottom', 'cargo_pants', BOTH), ('bottom_shorts', 'bottom', 'bottom', 'cargo_shorts', BOTH),
    ('bottom_suit', 'bottom', 'bottom', 'suit_trousers', BOTH), ('bottom_skirt_midi', 'bottom', 'bottom', 'pencil_skirt_midi', (F,)),
    ('bottom_skirt_mini', 'bottom', 'bottom', 'fitted_mini_skirt', (F,)),
    # underwear top: always worn by the female base when no top or dress is worn
    ('under_top', 'underTop', 'top', 'bikini_top', (F,)),
    # dresses (top slot in Ara that also covers the legs)
    ('dress_cocktail', 'fullBody', 'top', 'cocktail_dress', (F,)),
    # shoes
    ('shoes_sneakers', 'shoes', 'shoes', 'sneakers', BOTH), ('shoes_oxfords', 'shoes', 'shoes', 'oxfords', BOTH),
    ('shoes_loafers', 'shoes', 'shoes', 'loafers', BOTH), ('shoes_boots', 'shoes', 'shoes', 'combat_boots', BOTH),
    ('shoes_tall_boots', 'shoes', 'shoes', 'tall_boots', BOTH), ('shoes_sandals', 'shoes', 'shoes', 'sandals', BOTH),
    ('shoes_heels', 'shoes', 'shoes', 'heels', (F,)),
    # hats
    ('hat_cap', 'hat', 'hat', 'baseball_cap', BOTH), ('hat_fedora', 'hat', 'hat', 'fedora01', BOTH),
    # accessories
    ('glasses_sun', 'glasses', 'accessories', 'sunglasses', BOTH), ('glasses_aviator', 'glasses', 'accessories', 'aviators', BOTH),
    ('glasses_sleek', 'glasses', 'accessories', 'sunglasses_sleek', BOTH),
    ('watch_steel', 'wrist', 'accessories', 'watch_silver', BOTH), ('watch_gold', 'wrist', 'accessories', 'watch_gold', BOTH),
    ('bracelet_bangles', 'wrist', 'accessories', 'bangles', BOTH),
    ('necklace_gold', 'necklace', 'accessories', 'gold_necklace', BOTH), ('necklace_pearl', 'necklace', 'accessories', 'pearl_necklace', BOTH),
    ('necklace_chain', 'necklace', 'accessories', 'cuban_chain', BOTH), ('necklace_pendant', 'necklace', 'accessories', 'fine_pendant', BOTH),
    ('ring_gold', 'ring', 'accessories', 'gold_ring', BOTH),
    ('earrings_studs', 'earrings', 'earrings', 'studs', BOTH), ('earrings_hoops', 'earrings', 'earrings', 'small_hoops', BOTH),
    ('earrings_big_hoops', 'earrings', 'earrings', 'big_hoops', BOTH), ('earrings_pearl', 'earrings', 'earrings', 'pearl_drops', BOTH),
]

# texture-only variants: (kind, option id, ara param, value)
EYE_COLORS = ['brown', 'brownlight', 'darkbrown', 'blackbrown', 'blue', 'lightblue', 'deepblue', 'bluegreen', 'green', 'grey', 'ice']
BROW_STYLES = ['eyebrow001', 'eyebrow002', 'eyebrow003', 'eyebrow004', 'eyebrow005', 'eyebrow006', 'eyebrow007', 'eyebrow008', 'eyebrow009', 'eyebrow010', 'eyebrow011', 'eyebrow012']
SKIN_TEXTURES = {
    'male': ['young_caucasian_male', 'young_african_male', 'young_asian_male', 'middleage_caucasian_male', 'old_caucasian_male'],
    'female': ['young_caucasian_female', 'young_african_female', 'young_asian_female', 'middleage_caucasian_female', 'old_caucasian_female'],
}

CLIPS = ['idle', 'walk', 'run', 'wave', 'cheer', 'clap', 'laugh', 'talk', 'dance_groove', 'bow', 'thumbs_up', 'look_around', 'sit_idle']


def base_params(sex):
    male = sex == 'male'
    return {
        'name': f'{sex}_base', 'seed': 7, 'gender': 1 if male else 0, 'ageYears': 25,
        'muscle': 0.5, 'weight': 0.5, 'height': 0.5, 'proportions': 0.5, 'attractiveness': 0.5, 'makeup': 0,
        'african': 0.33, 'asian': 0.33, 'caucasian': 0.34, 'breastSize': 0.5, 'breastFirmness': 0.5, 'modifiers': {},
        'skin': 'young_caucasian_male' if male else 'young_caucasian_female', 'skinTint': '#ffffff',
        'eyes': 'brown', 'eyebrows': 'eyebrow001' if male else 'eyebrow009', 'eyelashes': 'eyelashes01' if male else 'eyelashes02',
        'hair': 'none', 'hairTint': '#ffffff', 'facialHair': 'none', 'outfit': 'none', 'top': 'none', 'jacket': 'none',
        'bottom': 'none', 'underwear': True, 'accessories': [], 'shoes': 'none', 'hat': 'none', 'earrings': 'none', 'tattoos': [],
        'detail': 'medium', 'rig': 'game', 'faceBones': True, 'restPose': 'A', 'animations': False,
        'faceShapes': True, 'speechShapes': False, 'teeth': 'teeth_base', 'tongue': True, 'expression': 'neutral',
    }
