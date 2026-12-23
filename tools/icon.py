# Draws the launcher icons: a clock with a keyhole.
import math, struct, sys, zlib
def png(path, n):
    rows = []
    for y in range(n):
        row = bytearray(b'\0')
        for x in range(n):
            r = [0, 0, 0]
            for sx, sy in ((.25, .25), (.75, .25), (.25, .75), (.75, .75)):
                u, v = (x + sx) / n * 2 - 1, (y + sy) / n * 2 - 1
                d = math.hypot(u, v); a = math.atan2(v, u)
                c = (27 - 10 * v, 33 - 12 * v, 69 - 20 * v)
                if .72 < d < .84: c = (255, 209, 102)
                if .56 < d < .66 and abs((a / (math.pi / 6) + .5) % 1 - .5) < .1: c = (255, 209, 102)
                if math.hypot(u, v + .14) < .2 or (-.05 < v < .4 and abs(u) < .07 + max(0, v) * .28): c = (243, 241, 234)
                r = [p + q / 4 for p, q in zip(r, c)]
            row += bytes(int(max(0, min(255, q))) for q in r)
        rows.append(bytes(row))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(b''.join(rows), 9)) + chunk(b'IEND', b''))
png(sys.argv[1] + '/icon.png', 80); png(sys.argv[1] + '/largeIcon.png', 130)
