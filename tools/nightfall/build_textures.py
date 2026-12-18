"""NIGHTFALL surface textures from ambientCG (CC0) 1K-JPG sets: colour and OpenGL normal map, resized for phones.

Usage: python3 tools/nightfall/build_textures.py <folder with the unzipped ambientCG sets> assets/nightfall/textures
Writes <id>_c.jpg (colour) and <id>_n.jpg (normal) at 512 px and at 256 px (<id>_c_lo.jpg ...) for the low texture setting.
"""
import os, sys
from PIL import Image, ImageEnhance

# game id: (ambientCG set, colour brightness, colour saturation)
SETS = {
    'asphalt': ('Asphalt031', 0.62, 0.8),
    'concrete': ('Concrete031', 0.9, 0.8),
    'panel': ('CorrugatedSteel005', 0.62, 0.7),
    'brick': ('Bricks097', 0.7, 0.85),
    'sheet': ('CorrugatedSteel009', 0.62, 0.8),
    'painted': ('CorrugatedSteel007B', 0.6, 0.55),
    'plate': ('MetalPlates006', 0.85, 0.8),
    'rust': ('Rust004', 0.75, 0.8),
    'wood': ('Planks021', 0.55, 0.7),
    'tiles': ('Facade001', 0.8, 0.6),
}


def main(src, dst):
    os.makedirs(dst, exist_ok=True)
    for gid, (name, bright, sat) in SETS.items():
        base = os.path.join(src, name, f'{name}_1K-JPG')
        col = Image.open(base + '_Color.jpg').convert('RGB')
        col = ImageEnhance.Color(ImageEnhance.Brightness(col).enhance(bright)).enhance(sat)
        nrm = Image.open(base + '_NormalGL.jpg').convert('RGB')
        for size, suffix in ((512, ''), (256, '_lo')):
            col.resize((size, size), Image.LANCZOS).save(os.path.join(dst, f'{gid}_c{suffix}.jpg'), quality=82, optimize=True)
            nrm.resize((size, size), Image.LANCZOS).save(os.path.join(dst, f'{gid}_n{suffix}.jpg'), quality=86, optimize=True)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
