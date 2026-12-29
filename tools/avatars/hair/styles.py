"""Which hairstyle of which pack becomes which garment (`build.py`). `src`: pack (w1 = "mhair", m1/m2/m8 = "mhair1/2/8", see README.md) and number in it.

The ids of the hair the app had before are kept, so stored looks, costumes and sample people get the better hair without a change.
`above`: what hangs lower than this height is left out. `puff`: how far it stands off the skull. `scalp`: how covered the skull must be to be painted under it.
"""
F, M = dict(sex='female'), dict(sex='male')
HAIR = {
    'female_hair_long_brown': dict(F, src='w1_20'),
    'female_hair_ponytail': dict(F, src='w1_04'),
    'female_hair_side_braid': dict(F, src='w1_17'),
    'female_hair_auburn_bob_bangs': dict(F, src='w1_05'),
    'female_hair_blonde_bob': dict(F, src='w1_03'),
    'female_hair_braided_updo': dict(F, src='w1_10'),
    'female_hair_rose_long': dict(F, src='w1_13'),
    'female_hair_wavy_ombre': dict(F, src='w1_15'),
    'female_hair_lilac_bangs': dict(F, src='w1_18'),
    'female_hair_messy_updo': dict(F, src='w1_02'),
    'female_hair_pixie': dict(F, src='w1_12'),
    'female_hair_half_bun': dict(F, src='w1_11'),
    'female_hair_low_bun': dict(F, src='w1_09'),
    'female_hair_curly_ponytail': dict(F, src='w1_06'),
    'female_hair_long_layers': dict(F, src='w1_16'),
    'female_hair_half_up': dict(F, src='w1_19'),
    'male_hair_black_crop': dict(M, src='m2_12'),
    'male_hair_brown_short': dict(M, src='m1_08'),
    'male_hair_side_fringe': dict(M, src='m2_03'),
    'male_hair_swept_back': dict(M, src='m2_13'),
    'male_hair_choppy': dict(M, src='m1_02'),
    'male_hair_layered': dict(M, src='m2_04'),
    'male_hair_quiff': dict(M, src='m1_05', scalp=.6),
    'male_hair_spiky': dict(M, src='m2_15'),
    'male_hair_afro': dict(M, src='m8_12', above=1.70),
    'male_hair_slicked': dict(M, src='m2_11'),
    'male_hair_curtains': dict(M, src='m1_07', scalp=.55),
    'male_hair_messy_curls': dict(M, src='m8_09'),
    'male_hair_long_waves': dict(M, src='m8_04'),
    'male_hair_half_up': dict(M, src='m8_03'),
    'male_hair_bun': dict(M, src='m2_14'),
}
