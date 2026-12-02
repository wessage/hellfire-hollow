# Render an 8x16 bitmap font (ASCII 32..126) from DejaVu Sans Mono Bold for the test SDK / demos.
from PIL import Image, ImageDraw, ImageFont
import sys
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 14)
rows = []
for ch in range(32, 127):
    img = Image.new('L', (8, 16), 0)
    d = ImageDraw.Draw(img)
    d.text((0, -1), chr(ch), font=font, fill=255)
    bits = []
    for y in range(16):
        b = 0
        for x in range(8):
            if img.getpixel((x, y)) > 110:
                b |= 0x80 >> x
        bits.append(b)
    rows.append(bits)
out = ['// 8x16 font rendered from DejaVu Sans Mono Bold (Bitstream Vera license). ASCII 32..126.',
       '#ifndef FONT_H', '#define FONT_H', 'static const unsigned char font8x16[95][16] = {']
for ch, bits in zip(range(32, 127), rows):
    out.append('  {' + ','.join('0x%02x' % b for b in bits) + '}, // ' + repr(chr(ch)))
out += ['};', '#endif', '']
open(sys.argv[1], 'w').write('\n'.join(out))
# preview a few glyphs
for ch in 'Ag@':
    bits = rows[ord(ch) - 32]
    print('\n'.join(''.join('#' if b & (0x80 >> x) else '.' for x in range(8)) for b in bits))
