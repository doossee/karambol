# The sign of the game for the home screens of phones: python3 art/icon.py
import struct, zlib
INK, RING = (12, 13, 15), (255, 90, 31)
def icon(path, n):
    radius, half = n * 51 / 180, n * 11.5 / 180
    def pixel(x, y):
        d = abs(((x + .5 - n / 2) ** 2 + (y + .5 - n / 2) ** 2) ** .5 - radius)
        k = max(0, min(1, half - d + .5))
        return bytes(round(a + (b - a) * k) for a, b in zip(INK, RING))
    rows = b''.join(b'\0' + b''.join(pixel(x, y) for x in range(n)) for y in range(n))
    part = lambda name, data: struct.pack('>I', len(data)) + name + data + struct.pack('>I', zlib.crc32(name + data))
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0)) + part(b'IDAT', zlib.compress(rows, 9)) + part(b'IEND', b''))
icon('public/assets/icon.png', 180)
icon('phone/ios/Karambol/Assets.xcassets/AppIcon.appiconset/icon.png', 1024)
