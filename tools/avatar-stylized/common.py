"""Shared constants of the stylized avatar pipeline (tools/avatar-stylized). The body of each sex is fixed: one height, one
weight, one head size, so every wardrobe item is made once for that body and fits it exactly."""

# Fixed standing height in metres (top of the head to the soles).
HEIGHT = {'male': 1.78, 'female': 1.66}

# Where the head budget starts (fraction of the height, just under the chin) when simplifying.
HEAD_FROM = 0.83

# The skeleton and the animation clips come from the MakeHuman bases of the older creator (CC0 data, see assets/characters/THIRD_PARTY.md).
MH_DIR = 'assets/avatar-creator'
