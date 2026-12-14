"""Shared constants of the stylized avatar pipeline (tools/avatar-stylized). The body of each sex is fixed: one height, one
weight, one head size, so every wardrobe item is made once for that body and fits it exactly."""

# Fixed standing height in metres (top of the head to the soles).
HEIGHT = {'male': 1.78, 'female': 1.66}

# Where the head budget starts (fraction of the height, just under the chin) when simplifying.
HEAD_FROM = 0.83

# The skeleton and the animation clips come from the MakeHuman bases of the older creator (CC0 data, see assets/characters/THIRD_PARTY.md).
MH_DIR = 'assets/avatar-creator'

# Hands and feet get their own triangle budgets and texels (2026-12-14, owner: "eller kötü, parmaklar kalın düzgün olsun"): a hand is the part of
# the arm farther out than HAND_LEN from the finger tips (the wrist plus a little forearm, so the seam is smooth), a foot is everything below FOOT_TOP.
HAND_LEN = 0.19
FOOT_TOP = 0.09


def hand_x(pos):
    """x beyond which (|x|) the surface counts as hand, from the body's own widest point (the finger tips of the T pose)."""
    return float(abs(pos[:, 0]).max()) - HAND_LEN
