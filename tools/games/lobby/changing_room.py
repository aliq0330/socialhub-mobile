"""
The surfaces of Yakan Top's changing room: one picture of 4 x 4 fields put together from the surfaces of the games (wood, tiles, lockers of the school: CC0, see
assets/games/THIRD_PARTY.md; steel and plaster of Dev Top; banners and pads of the sports hall), wood and tiles in the colours of this one.
  python tools/games/lobby/changing_room.py <repository>   ->  assets/games/dodgeball/lobby_tiles.jpg
"""
import sys
import numpy as np
from PIL import Image
A = f'{sys.argv[1]}/assets/games'; N = 512
S, G, H = (Image.open(f'{A}/{p}').convert('RGB') for p in ('hideseek/tiles.jpg', 'giantball/tiles.jpg', 'dodgeball/hall.jpg'))
def cut(im, c, r, box=(0, 0, 1, 1), n=N): q = im.width / 4; return im.crop([int((v + (c if k % 2 == 0 else r)) * q) for k, v in enumerate(box)]).resize((n, n), Image.LANCZOS)
def tone(im, col, k=1.0, soft=1.0):
    """The same relief in another colour."""
    a = np.asarray(im, np.float32) / 255; g = a.mean(-1, keepdims=True); g = 1 + (g / g.mean() - 1) * soft; return Image.fromarray((np.clip(g * np.array(col) / 255 * k, 0, 1) * 255).astype(np.uint8))
F = [tone(cut(S, 2, 0), (222, 158, 92), 1, 1.3), tone(cut(S, 0, 1), (214, 224, 246), 1, .8), tone(cut(S, 3, 2), (62, 76, 140), 1, .8), cut(G, 3, 2), cut(H, 0, 1), cut(H, 1, 1), cut(H, 0, 2), cut(H, 1, 2),
     tone(cut(S, 0, 3), (150, 166, 214), 1, .8), cut(G, 2, 2), tone(cut(S, 1, 1), (240, 240, 244), 1, .7), tone(cut(S, 3, 3, (.01, .51, .245, .985)), (200, 208, 228), 1, 1.3), tone(cut(S, 2, 2), (206, 140, 78), 1, 1.2), cut(H, 3, 3), cut(H, 3, 1), Image.new('RGB', (N, N), (232, 235, 242))]
Image.fromarray(np.concatenate([np.concatenate([np.asarray(f) for f in F[i * 4:i * 4 + 4]], 1) for i in range(4)], 0)).save(f'{A}/dodgeball/lobby_tiles.jpg', quality=84, optimize=True)
