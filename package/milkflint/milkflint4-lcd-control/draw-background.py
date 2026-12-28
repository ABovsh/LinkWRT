"""The milk background of the panel, 320x240: waves of milk over Monokai's ground. Only the standard library."""
import math, struct, sys, zlib
W, H = 320, 240
BAYER = ((0, 8, 2, 10), (12, 4, 14, 6), (3, 11, 1, 9), (15, 7, 13, 5))
GROUND, DEEP, MILK = (39, 40, 34), (24, 25, 21), (248, 248, 242)
PINK, ORANGE, CYAN = (249, 38, 114), (253, 151, 31), (102, 217, 239)
mix = lambda a, b, t: tuple(x + (y - x) * t for x, y in zip(a, b))
smooth = lambda t: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, t)))
# each wave: height at the left, slope, swing, length, start, how much milk
WAVES = [(118, -.30, 13, 210, .4, .055), (168, -.24, 12, 180, 2.2, .075), (214, -.16, 9, 165, 4.1, .11), (240, -.07, 6, 140, 1.0, .34)]
rows = []
for y in range(H):
    row = bytearray([0])
    for x in range(W):
        c = mix(GROUND, DEEP, smooth((y / H + x / W) / 1.7))
        c = mix(c, PINK, .17 * math.exp(-((x - 12) ** 2 + (y - 0) ** 2) / 9000))
        c = mix(c, ORANGE, .07 * math.exp(-((x - 120) ** 2 + (y + 20) ** 2) / 8000))
        c = mix(c, CYAN, .08 * math.exp(-((x - 330) ** 2 + (y - 60) ** 2) / 9000))
        for top, slope, swing, length, start, milk in WAVES:
            edge = top + slope * x + swing * math.sin(2 * math.pi * x / length + start)
            d = y - edge
            if d > -1:
                c = mix(c, MILK, milk * smooth(d + 1) * (.35 + .65 * math.exp(-d / 26)))
                c = mix(c, MILK, milk * .9 * math.exp(-((d - 1) / 1.6) ** 2))
            else:
                c = mix(c, (0, 0, 0), .16 * math.exp((d + 1) / 7))
        # the panel shows 32 steps of red and blue: a fine pattern hides them
        row += bytes(max(0, min(255, round(v + (BAYER[y % 4][x % 4] - 7.5) / 3))) for v in c)
    rows.append(bytes(row))
chunk = lambda k, d: struct.pack(">I", len(d)) + k + d + struct.pack(">I", zlib.crc32(k + d))
open(sys.argv[1], "wb").write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + chunk(b"IEND", b""))
