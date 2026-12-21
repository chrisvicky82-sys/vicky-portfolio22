"""Monitor shot -> person cut-out layer + room with the person filled in."""
import cv2, numpy as np, sys
from PIL import Image
from rembg import remove, new_session
src, out = sys.argv[1:3]
im = cv2.imread(src); H, W = im.shape[:2]
u = np.array(remove(Image.fromarray(im[..., ::-1]), session=new_session('u2net'), only_mask=True)).astype(np.float32) / 255
v = im.astype(np.float32).max(2) / 255
x = np.arange(W, dtype=np.float32)
q = lambda pts: np.polyval(np.polyfit(*zip(*pts), 2), x)
top = q([(430, 323), (700, 336), (1344, 350), (2000, 335), (2250, 323)]); bot = q([(430, 1116), (700, 1108), (1000, 1101), (1700, 1101), (2000, 1108), (2250, 1117)])
yy = np.arange(H, dtype=np.float32)[:, None]
scr = ((yy > top + 4) & (yy < bot - 4) & (x > 416) & (x < 2272))
solid = (u > .5).astype(np.uint8)
k = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
near, core = cv2.dilate(solid, k(61)), cv2.erode(solid, k(25))
dark = np.clip((.60 - v) / .22, 0, 1)
a = np.where(scr, np.maximum(core, dark * near), cv2.GaussianBlur(solid.astype(np.float32), (0, 0), 2))
# fill anything enclosed (headphones, ears)
b = (a > .5).astype(np.uint8); n, l, st, _ = cv2.connectedComponentsWithStats(1 - b)
for i in range(1, n):
    if st[i, 4] < 60000 and st[i, 1] > 0: a[l == i] = 1
n, l, st, _ = cv2.connectedComponentsWithStats((a > .3).astype(np.uint8))
a *= cv2.dilate((l == 1 + np.argmax(st[1:, 4])).astype(np.uint8), k(5))
a = cv2.GaussianBlur(a.astype(np.float32), (0, 0), 1.0)
Image.fromarray(np.dstack([im[..., ::-1], (a * 255).astype(np.uint8)])).save(out + '/me-back.webp', quality=90, exact=True)
# room: mirror each row outwards from the edge of the person, then the screen as a clean glow
hole = cv2.dilate((a > .02).astype(np.uint8), k(75)); bg = im.astype(np.float32).copy()
for y in range(H):
    xs = np.nonzero(hole[y])[0]
    if not len(xs): continue
    L, R = xs[0], xs[-1]; xx = np.arange(L, R + 1)
    li, ri = np.clip(2 * L - xx, 0, W - 1), np.clip(2 * R - xx, 0, W - 1)
    # follow the bezel's curve while copying sideways
    ly = np.clip(y + (bot[li] - bot[xx]), 0, H - 1).round().astype(int); ry = np.clip(y + (bot[ri] - bot[xx]), 0, H - 1).round().astype(int)
    w = np.clip((xx - (L + R) / 2) / max(40, (R - L) * .3) + .5, 0, 1)[:, None]
    bg[y, L:R + 1] = im[ly, li] * (1 - w) + im[ry, ri] * w
g = np.exp(-(((x - 1344) / 760) ** 2 + ((yy - 700) / 420) ** 2))[..., None]
cream = np.float32([176, 226, 252]) * (1 - g) + np.float32([232, 250, 255]) * g
m = cv2.GaussianBlur((scr & (hole > 0)).astype(np.float32), (0, 0), 14)[..., None]; m = m * scr[..., None]
# below the bezel the copied rays bend, so melt them into soft shadow
low = cv2.GaussianBlur(((hole > 0) & (yy > bot + 70)).astype(np.float32), (0, 0), 18)[..., None]
bg = bg * (1 - low) + cv2.GaussianBlur(bg, (0, 0), 45) * .75 * low
hard = (scr & (hole > 0))[..., None]
bg = np.where(hard, cream * np.maximum(m, .75) + bg * (1 - np.maximum(m, .75)), bg)
bg = np.where(scr[..., None], cream * .5 + bg * .5, bg)
cv2.imwrite(out + '/room.jpg', bg, [cv2.IMWRITE_JPEG_QUALITY, 88])
print('screen top', np.polyfit(x / W, top / H, 2), 'bottom', np.polyfit(x / W, bot / H, 2))
chk = im * a[..., None] + np.float32([255, 60, 0]) * (1 - a[..., None])
if len(sys.argv) > 3: cv2.imwrite(sys.argv[3], cv2.resize(np.hstack([bg, chk]), None, fx=.36, fy=.36))
