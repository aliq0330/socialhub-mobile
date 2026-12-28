"""The café at sunset: a low sun through the canal windows and all lamps lit."""
import cafe


def build(layouts):
    S = cafe.build(layouts, 'sunset')
    S.id = 'cafe-sunset'
    return S
