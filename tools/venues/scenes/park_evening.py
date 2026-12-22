"""The park at the blue hour: the same place with the sun gone and the lamps lit."""
import park


def build(layouts):
    S = park.build(layouts, evening=True)
    S.id = 'park-evening'
    return S
