"""The places the table games are played in (`src/features/games/kit/stage/rooms.ts`), from Poly Haven panoramas (CC0).

    python3 tools/games/rooms/build_rooms.py <folder with <name>_2k.hdr files>   ->   assets/games/rooms/<id>.jpg

Every picture is blurred with a round lens in linear light, so that lamps become discs of light as behind a real camera, and stored with the curve
1 - exp(-light): the shader turns it back, so reflections keep their strength. One file is the background and the light of the scene.
"""
import os, sys
import numpy as np
from PIL import Image

ROOMS = {  # id: (panorama, turn so that its best side is ahead, blur in % of the width, exposure)
    'tavern': ('cowboy_town_saloon', 0.36, 0.8, 1.0), 'ballroom': ('ballroom', 0.5, 0.8, 1.0), 'market': ('leadenhall_market', 0.5, 0.8, 1.0),
    'garden': ('little_paris_eiffel_tower', 0.6, 0.9, 1.0), 'harbour': ('golden_bay', 0.45, 0.75, 1.0), 'concert': ('music_hall_01', 0.5, 0.75, 1.0),
    'arena': ('circus_arena', 0.5, 0.8, 1.0), 'umbrellas': ('outdoor_umbrellas', 0.5, 0.75, 1.0), 'lounge': ('aft_lounge', 0.5, 0.75, 1.0), 'fireside': ('lythwood_lounge', 0.1, 0.8, 1.0),
}
W, H = 1536, 768


def read_hdr(path):
    data = open(path, 'rb').read()
    head, _, rest = data.partition(b'\n\n')
    line, _, body = rest.partition(b'\n')
    h, w = int(line.split()[1]), int(line.split()[3])
    raw = np.frombuffer(body, np.uint8)
    out = np.zeros((h, w, 4), np.uint8)
    p = 0
    for y in range(h):
        assert raw[p] == 2 and raw[p + 1] == 2, 'only run-length coded files'
        p += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(raw[p]); p += 1
                if n > 128:
                    out[y, x:x + n - 128, c] = raw[p]; p += 1; x += n - 128
                else:
                    out[y, x:x + n, c] = raw[p:p + n]; p += n; x += n
    return out[..., :3].astype(np.float32) * (2.0 ** (out[..., 3:].astype(np.float32) - 136))


def lens(img, radius):
    """Round blur; wider near the poles, where the panorama is stretched."""
    h, w, _ = img.shape
    pad = radius * 2
    big = np.concatenate([img[:, -pad:], img, img[:, :pad]], 1)
    big = np.concatenate([big[pad:0:-1], big, big[-2:-pad - 2:-1]], 0)
    yy, xx = np.mgrid[0:big.shape[0], 0:big.shape[1]]
    r = np.hypot(np.minimum(yy, big.shape[0] - yy), np.minimum(xx, big.shape[1] - xx))
    k = np.clip(radius + 0.5 - r, 0, 1); k /= k.sum()
    f = np.fft.rfft2(k)
    out = np.stack([np.fft.irfft2(np.fft.rfft2(big[..., c]) * f, big.shape[:2]) for c in range(3)], -1)
    return np.maximum(out[pad:pad + h, pad:pad + w], 0)


for name, (src, turn, blur, exposure) in ROOMS.items():
    path = os.path.join(sys.argv[1], src + '_2k.hdr')
    img = read_hdr(path)
    img = np.roll(img, int(img.shape[1] * turn), 1)
    weight = np.cos((np.linspace(0, 1, img.shape[0]) - 0.5) * np.pi)[:, None]
    lum = img @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    mean = (np.minimum(lum, 6 * np.median(lum) + 1e-3) * weight).sum() / (weight.sum() * img.shape[1])
    img = np.minimum(img * (0.3 * exposure / mean), 40)
    img = lens(img, int(img.shape[1] * blur / 100))

    code = (1 - np.exp(-img)) ** (1 / 2.2)
    pic = Image.fromarray((np.clip(code, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((W, H), Image.LANCZOS)
    pic.save(f'assets/games/rooms/{name}.jpg', quality=84, optimize=True, progressive=False)
    print(name, os.path.getsize(f'assets/games/rooms/{name}.jpg') // 1024, 'KB')
