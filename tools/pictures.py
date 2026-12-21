"""Comic drawings -> web size; drawings + reel frames -> 5:4 wall pictures."""
import cv2, os, sys
A, R, out = sys.argv[1:4]; os.makedirs(out + '/comic', exist_ok=True); os.makedirs(out + '/walls', exist_ok=True)
J = [cv2.IMWRITE_JPEG_QUALITY, 86]
comic = {'me': 'comic-me', 'headphones': 'headphones', 'can': 'red bull drink-clean', 'cables': 'cables-clean', 'key': 'last key', 'eyes': 'Eyes', 'hands': 'Hands click'}
n = 0
def wall(im, cx, cy, h):
    global n
    H, W = im.shape[:2]; ch = int(H * h); cw = int(ch * 1.25)
    if cw > W: cw = W; ch = int(W / 1.25)
    x = int(min(max(cx * W - cw / 2, 0), W - cw)); y = int(min(max(cy * H - ch / 2, 0), H - ch))
    cv2.imwrite(f'{out}/walls/{n:02d}.jpg', cv2.resize(im[y:y + ch, x:x + cw], (960, 768), interpolation=cv2.INTER_AREA if cw > 960 else cv2.INTER_CUBIC), J); n += 1
crop = {'me': (.5, .5, 1), 'headphones': (.45, .5, 1), 'can': (.5, .5, 1), 'cables': (.5, .5, 1), 'key': (.48, .5, 1), 'eyes': (.5, .5, 1), 'hands': (.45, .45, 1)}
ims = {k: cv2.imread(f'{A}/{f}.jpg') for k, f in comic.items()}
for k, im in ims.items():
    if k != 'hands': cv2.imwrite(f'{out}/comic/{k}.jpg', im, J)
def reel(name, t, cy):
    c = cv2.VideoCapture(f'{R}/{name}.mp4'); c.set(cv2.CAP_PROP_POS_MSEC, t * 1000); ok, f = c.read(); assert ok, name; wall(f, .5, cy, 1)
def drawing(k): wall(ims[k], *crop[k])
# drawings and client work alternate so neighbouring walls never look alike
drawing('me'); reel('ClientProject1', 2, .42); drawing('hands'); reel('ClientProject2', 5, .4); drawing('eyes'); reel('AdCreative1', 5, .62)
drawing('cables'); reel('ClientProject4', 2, .55); drawing('headphones'); reel('ClientProject5', 2, .25); drawing('can'); reel('AdCreative4', 5, .42)
drawing('key'); reel('ClientProject5', 5, .4); reel('DOGW5qpgfDI', 2, .5); reel('DJ4B0gHJIJX', 2, .45)
print(n, 'wall pictures')
