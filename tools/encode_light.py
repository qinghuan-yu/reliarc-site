"""Pack Cycles' irradiance buffer for sampling by the room shader."""
from pathlib import Path
import hashlib
import json
import subprocess
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.scratch'


def irradiance():
    with np.load(CACHE / 'light.npz') as data:
        rgb = data['rgb']
        mesh = str(data['mesh'])
        samples = int(data['samples'])
    if hashlib.sha256((CACHE / 'hall.json').read_bytes()).hexdigest() != mesh:
        raise ValueError('Geometry has changed since the bake.')
    if not np.isfinite(rgb).all() or rgb.max() <= 0:
        raise ValueError('Irradiance is empty or invalid.')
    return rgb, mesh, samples


def pack(rgb):
    # The inverse transfer is in atrium.js. Filter in encoded space to keep
    # the shadow threshold relative to intensity. Each UV island has three
    # guard texels, more than the 3x3 stencil can reach.
    linear = np.maximum(rgb, 0)
    code = np.power(linear / (linear + 1.25), .45)
    pad = np.pad(code, ((1, 1), (1, 1), (0, 0)), mode='edge')
    result = np.empty(code.shape, dtype=np.uint8)
    for start in range(0, len(code), 128):
        tile = code[start:start+128]
        height, width = tile.shape[:2]
        total = tile * 2.5
        weight = np.full((height, width), 2.5, dtype=np.float32)
        for y in range(3):
            for x in range(3):
                if x == y == 1:
                    continue
                other = pad[start+y:start+y+height, x:x+width]
                gap = (tile[:, :, 1] - other[:, :, 1]) * 24
                confidence = (1 if x == 1 or y == 1 else .48) / (1 + gap*gap)
                total += other * confidence[:, :, None]
                weight += confidence
        result[start:start+height] = total * (255 / weight[:, :, None]) + .5
    return result


def encode(code, quality):
    h, w = code.shape[:2]
    proc = subprocess.run([
        'ffmpeg', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
        '-s', f'{w}x{h}', '-i', '-', '-frames:v', '1', '-c:v', 'libwebp',
        '-compression_level', '6', '-quality', str(quality), '-f', 'webp', '-'
    ], input=code.tobytes(), capture_output=True, check=True)
    if proc.stdout[8:12] != b'WEBP':
        raise ValueError('Expected one WebP texture.')
    return proc.stdout


if __name__ == '__main__':
    rgb, mesh, samples = irradiance()
    quality = 91
    texture = encode(pack(rgb), quality)
    record = dict(mesh=mesh, samples=samples, quality=quality,
                  texture=hashlib.sha256(texture).hexdigest())
    (ROOT / 'site/art/bounce.webp').write_bytes(texture)
    (ROOT / 'tools/light.json').write_text(json.dumps(record, indent=2)+'\n', encoding='utf-8', newline='\n')
    print(f'Packed {len(texture):,} bytes at {samples} samples.')
