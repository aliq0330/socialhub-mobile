"""The café in the evening: dark streets outside, lamps and candles inside."""
import cafe


def build(layouts):
    S = cafe.build(layouts, 'evening')
    S.id = 'cafe-evening'
    return S
