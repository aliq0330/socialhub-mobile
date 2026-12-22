"""The themed costumes: a garment may be made of several free sources (costume.py). Pieces of the `full` kind go in the top slot and stand in for the slots in `covers`.
k(sex, slot, words, Turkish name, English name, parts, options)"""
from costume import *
import catalog
K = []
def k(sex, slot, w, tr, en, parts, **o): K.append((sex, slot, f"{sex}_{'top' if slot == 'full' else slot}_{w}", tr, en, parts, o))
hair = lambda s, w, **o: (lambda c: dict(src=c[2], kind='hair', above=False, **{**{a: b for a, b in c[6].items() if a in ('tint', 'contrast', 'ramp', 'gain', 'sat', 'satmin', 'noalpha', 'floor', 'part')}, 'tris': 4500, **o}))(next(c for c in catalog.C if c[3] == f'{s}_hair_{w}'))
EYE_ = dict(male=1.754, female=1.757)
def cap(kind, paint, **o): return dict(make=kind, kind='hair', paint=paint, **o)
def on(base, kind, paint, **o): return dict(make=kind, kind='hair', paint=paint, on=base, above=False, **o)
def helmet(c, **o): d = cap('dome', steel(c), **{**dict(y=1.812, drop=.05, **{'from': 1.0}), **o}); return d
hat = lambda n, **o: dict(src=n, kind='hair', **{**dict(rigid=True, tris=4500), **o})
tash = lambda c, **o: dict(src='moustacheviking', kind='hair', face=True, above=False, tint=c, tris=900, subd=300, ease=.003, **o)
beard = lambda c, **o: dict(src='beardviking', kind='hair', face=True, above=False, **{**dict(tint=c, tris=2600, ease=.002), **o})
def tuck(a0, w):  # the wide shoulder flaps of the source are drawn in: beyond a0 the mail ends within w
    def f(p): x = np.abs(p[:, 0]); s = np.where((x > a0) & (p[:, 1] < 1.66), a0 + w * (1 - np.exp(-(x - a0) / w)), x); return np.c_[np.sign(p[:, 0]) * s, p[:, 1:]]
    return f
coif = lambda **o: dict(src='wesnoth_chainmail_hood', kind='hair', tex='chainmail_hood.png', gain=1.3, above_y=1.5, **o)
plates = lambda **o: dict(src='matcreator_mc-scifi-armor_jupiter7', kind='full', **{**dict(tris=5000, smooth=.05, over=.009, fill=True), **o})
suit = lambda **o: dict(src='matcreator_mc-skinsuit_2022', kind='full', normal=False, **{'tris': 3000, **o})
cape = lambda c, **o: dict(cape=True, paint=cape_paint(c, **{k_: v_ for k_, v_ in o.items() if k_ in ('trim', 'edge', 'top', 'ermine', 'pattern')}), **{k_: v_ for k_, v_ in o.items() if k_ in ('bottom', 'hem', 'fold', 'front')})
robe = lambda n, **o: dict(src=n, kind='full', skirt=True, **{'tris': 5500, **o})
ROB = 'donitz_monk_robe'
ALL = dict(covers=['bottom', 'shoes'])
crown = lambda **o: hat('brass_circlet_crown', paint=metal('#e0ae3e'), **o)
for s in ('male', 'female'):
    k(s, 'full', 'knight', 'Şövalye zırhı', "Knight's armour", [suit(paint=chain()), plates(paint=metal('#979ca4', .86, True))], feet=.12, rough=.5, metal=.15, **ALL)
    k(s, 'full', 'black_knight', 'Kara şövalye zırhı', 'Black knight armour', [suit(paint=chain('#565a62', '#15161a')), plates(tris=4600, paint=metal('#454a57', .86)), cape('#6b1019')], feet=.12, rough=.45, metal=.15, **ALL)
    h_ = helmet('#9aa0a8', peak=.022, ridge=.012, drop=0); k(s, 'hair', 'knight_helmet', 'Şövalye miğferi', "Knight's helmet", [coif(drape=.03, deform=tuck(*dict(male=(.12, .05), female=(.085, .04))[s])), h_, on(h_, 'band', steel('#c2a25a', rivets=26), nasal=.075)], rough=.42, metal=.2)
    k(s, 'full', 'spartan', 'Spartalı giysisi', 'Spartan outfit', [dict(src='toigo_shift_dress', kind='full', tris=2500, paint=cloth('#8e1b1f', '#c99a3a', hem=.035)), dict(src='matcreator_mc-scifi-armor_jupiter7', kind='full', tris=3500, smooth=.05, above_y=1.0, fill=True, paint=metal('#b9863c', .86)), cape('#9c1c20', bottom=.36)], covers=['bottom'], rough=.6)
    c_ = cap('corinthian', bronze(EYE_[s]), y=1.80); k(s, 'hair', 'spartan_helmet', 'Sorguçlu Spartalı miğferi', 'Crested Spartan helmet', [c_, on(c_, 'crest', hair_brush('#a3161c'))], rough=.42, metal=.2)
    k(s, 'full', 'ninja', 'Ninja kıyafeti', 'Ninja outfit', [dict(src='mindfront_f_ninja', kind='full', tris=8000, tint='#343845', contrast=1.1)], feet=.12, covers=['bottom', 'shoes', 'hair'])
    k(s, 'shoes', 'war_sandals', 'Uzun savaş sandaleti', 'Tall war sandals', [dict(src='elvs_caesar_sandals1', kind='shoes', tris=5500)])
M = 'male'; F = 'female'
k(M, 'hair', 'dark_helmet', 'Boynuzlu kara miğfer', 'Dark horned helmet', [hat('culturalibre_warrior_helmet_02', tris=6000, scale=(1.05, 1.03, 1.09), move=(0, .004, 0))], rough=.45, metal=.15)
k(F, 'hair', 'dragon_helmet', 'Ejder pulu miğfer', 'Dragon scale helmet', [hat('culturalibre_warrior_helmet', rigid=False)], rough=.5)
k(M, 'full', 'king', 'Kral cübbesi', "King's robe", [robe(ROB, paint=cloth('#7c1220', '#c99a3a', hem=.05, cuff=.03, mantle=True)), cape('#5b1330', trim='#c99a3a', ermine=True, pattern='fleur')], covers=['bottom'], knee=.36)
k(M, 'hair', 'king_crown', 'Kral tacı', "King's crown", [hair(M, 'swept_back', tris=3200), beard('#2c2420'), cap('crown', crown_paint()), tash('#2c2420')], rough=.5)
k(M, 'full', 'royal_guard', 'Kraliyet muhafızı', 'Royal guard', [suit(tris=2400, paint=chain()), plates(below=.6, tris=1500, paint=metal('#979ca4', .86, True)), dict(src='toigo_shift_dress', kind='full', tris=2500, paint=tabard('#1f3f7a', '#8f1d24', '#d0a648')), cape('#1f3f7a', trim='#d0a648')], feet=.12, rough=.6, **ALL)
k(M, 'hair', 'chainmail_hood', 'Zincir başlık', 'Chain mail hood', [coif(drape=.03, deform=tuck(.12, .05))], rough=.5)
k(M, 'top', 'viking_tunic', 'Viking tuniği', 'Viking tunic', [dict(src='rehmanpolanski_viking_tunic', kind='top', gain=1.5)])
k(M, 'bottom', 'viking_trousers', 'Viking pantolonu', 'Viking trousers', [dict(src='rehmanpolanski_viking_pants', kind='bottom', gain=1.2, tuck=.52)])
k(M, 'shoes', 'viking_boots', 'Viking botu', 'Viking boots', [dict(src='rehmanpolanski_viking_boots', kind='shoes', tris=5000)])
v_ = helmet('#8b8578', y=1.822, drop=0, ridge=.02); k(M, 'hair', 'viking_helmet', 'Boynuzlu miğfer', 'Horned helmet', [dict(src='scalpviking', kind='hair', tris=2500, tint='#a5602c', above=False), v_, on(v_, 'band', furry('#cfc3ad'), thick=.013, width=.034), on(v_, 'horns', horn), beard('#a5602c'), tash('#a5602c')], rough=.6)
k(M, 'full', 'wizard', 'Büyücü cübbesi', "Wizard's robe", [robe(ROB, tris=6500, paint=cloth('#25306e', '#c9a24a', hem=.035, cuff=.025, dots=('#e8d48a', 70, .017)))], covers=['bottom'], knee=.36)
k(M, 'hair', 'wizard_hat', 'Büyücü şapkası', "Wizard's hat", [hair(M, 'swept_back', tint='#dcdcdc', contrast=.6, below=1.83, tris=2500), cap('hat', hat_paint('#25306e', stars='#e8d48a', edge='#c9a24a'), y=1.812, tilt=.14), beard('#dcdcdc'), tash('#dcdcdc')])
k(M, 'full', 'monk', 'Keşiş cübbesi', "Monk's robe", [robe(ROB, tris=6500, gain=1.5)], covers=['bottom'], knee=.36)
k(M, 'hair', 'monk_hood', 'Keşiş kukuletası', "Monk's hood", [dict(src='donitz_monk_robe_hood', kind='hair', gain=1.5)])
k(F, 'full', 'queen', 'Kraliçe elbisesi', "Queen's dress", [robe('punkduck_medieval_dress', tris=7000), cape('#5b1330', trim='#c99a3a', ermine=True, pattern='fleur')], covers=['bottom'])
k(F, 'hair', 'queen_crown', 'Kraliçe tacı', "Queen's crown", [hair(F, 'auburn_bob_bangs'), crown()], rough=.5)
k(F, 'full', 'princess', 'Prenses elbisesi', 'Princess gown', [robe('mindfront_f_dress_05', tris=7500, gain=1.2), cape('#7a2560', trim='#d0a648', front=.075)], covers=['bottom'])
k(F, 'hair', 'princess_braid', 'Taçlı yan örgü', 'Side braid with circlet', [hair(F, 'side_braid', tint='#b98d55', contrast=.55), crown(scale=(1, .6, 1))], rough=.5)
k(F, 'top', 'viking_tunic', 'Viking tuniği', 'Viking tunic', [dict(src='rehmanpolanski_viking_tunic', kind='top', gain=1.5)])
k(F, 'bottom', 'viking_trousers', 'Viking pantolonu', 'Viking trousers', [dict(src='rehmanpolanski_viking_pants', kind='bottom', gain=1.2, tuck=.52)])
k(F, 'shoes', 'fur_boots', 'Kürklü bot', 'Fur-lined boots', [dict(src='punkduck_winter_boots', kind='shoes', tris=5000)])
w_ = helmet('#8b8578', y=1.822, drop=0, ridge=.02); k(F, 'hair', 'viking_helmet', 'Boynuzlu miğfer', 'Horned helmet', [hair(F, 'long_brown', tint='#c98f4e', below=1.822), w_, on(w_, 'band', furry('#cfc3ad'), thick=.013, width=.034), on(w_, 'horns', horn)], rough=.6)
k(F, 'full', 'witch', 'Cadı elbisesi', "Witch's dress", [robe('mindfront_f_dress_09', tris=6500, gain=1.5), cape('#2c1840', trim='#7a4bb0')], covers=['bottom'])
k(F, 'hair', 'witch_hat', 'Cadı şapkası', "Witch's hat", [hair(F, 'long_brown', tint='#3a2140', below=1.835), cap('hat', hat_paint('#26222e', band='#6a3fa0', buckle='#d9b24a', edge='#6a3fa0'), y=1.815, brim=.15, cone=.32, lean=.13, tilt=.16)])
k(F, 'full', 'goddess', 'Tanrıça elbisesi', 'Goddess dress', [robe('elvs_goddess_dress1', tris=8500)], knee=.3, covers=['bottom'])
k(F, 'hair', 'goddess_bun', 'Altın taçlı topuz', 'Updo with gold circlet', [hair(F, 'braided_updo'), crown(scale=(1, .5, 1))], rough=.5)
k(F, 'shoes', 'gold_sandals', 'Altın sandalet', 'Golden sandals', [dict(src='elvs_caesar_sandals1', kind='shoes', tris=5500, below=.2, tint='#c79a48', contrast=.5)])
k(F, 'full', 'elf', 'Elf elbisesi', 'Elven dress', [robe('elvs_goddess_dress5', tris=7500), cape('#1f4a38', trim='#c9b26a')], covers=['bottom'])
k(F, 'hair', 'elf_hair', 'Gümüş taçlı uzun sarı saç', 'Long blonde hair with silver circlet', [hair(F, 'long_brown', tint='#e2cb96', contrast=.7), hat('brass_circlet_crown', paint=metal('#c9d2dc'), scale=(1, .4, 1), move=(0, -.01, 0))], rough=.5)
# (id, sex, Turkish, English, top, bottom, shoes, hair): one tap in the creator puts all of them on
SETS = [
    (M, 'knight', 'Şövalye', 'Knight', 'knight', None, None, 'knight_helmet'), (M, 'black_knight', 'Kara şövalye', 'Black knight', 'black_knight', None, None, 'dark_helmet'),
    (M, 'king', 'Kral', 'King', 'king', None, 'brown_boots', 'king_crown'), (M, 'royal_guard', 'Kraliyet muhafızı', 'Royal guard', 'royal_guard', None, None, 'chainmail_hood'),
    (M, 'viking', 'Viking savaşçısı', 'Viking', 'viking_tunic', 'viking_trousers', 'viking_boots', 'viking_helmet'), (M, 'spartan', 'Spartalı', 'Spartan', 'spartan', None, 'war_sandals', 'spartan_helmet'),
    (M, 'wizard', 'Büyücü', 'Wizard', 'wizard', None, 'brown_boots', 'wizard_hat'), (M, 'monk', 'Keşiş', 'Monk', 'monk', None, 'brown_boots', 'monk_hood'), (M, 'ninja', 'Gölge ninja', 'Ninja', 'ninja', None, None, None),
    (F, 'knight', 'Şövalye', 'Knight', 'knight', None, None, 'knight_helmet'), (F, 'black_knight', 'Kara şövalye', 'Black knight', 'black_knight', None, None, 'dragon_helmet'),
    (F, 'queen', 'Kraliçe', 'Queen', 'queen', None, 'red_bow_flats', 'queen_crown'), (F, 'princess', 'Prenses', 'Princess', 'princess', None, 'red_bow_flats', 'princess_braid'),
    (F, 'viking', 'Viking savaşçısı', 'Viking', 'viking_tunic', 'viking_trousers', 'fur_boots', 'viking_helmet'), (F, 'spartan', 'Spartalı', 'Spartan', 'spartan', None, 'war_sandals', 'spartan_helmet'),
    (F, 'witch', 'Cadı', 'Witch', 'witch', None, 'brown_boots', 'witch_hat'), (F, 'goddess', 'Tanrıça', 'Goddess', 'goddess', None, 'gold_sandals', 'goddess_bun'),
    (F, 'elf', 'Elf prensesi', 'Elf', 'elf', None, 'brown_boots', 'elf_hair'), (F, 'ninja', 'Gölge ninja', 'Ninja', 'ninja', None, None, None)]
