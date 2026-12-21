"""Green-screen walk clip -> stabilised 60 fps colour+matte video and a saved path.
usage: python3 walk.py <clip.mp4> <out dir>   (needs opencv, scipy, ffmpeg)"""
import cv2, numpy as np, json, subprocess, sys
from scipy.ndimage import gaussian_filter1d
src, out = sys.argv[1:3]
cap = cv2.VideoCapture(src); F = []
while True:
    ok, f = cap.read()
    if not ok: break
    F.append(f.astype(np.float32) / 255)
H, W, CH, UP = 706, 480, 706, 1.5
F = [f[:H] for f in F]; N = len(F)

def key(f):
    b, g, r = cv2.split(f)
    d = g - np.maximum(r, b)
    a = 1 - np.clip((d - .035) / .135, 0, 1)
    # the translucent marks bottom right key as grey: need more certainty there
    m = np.zeros_like(a); m[560:680, 1125:1215] = 1
    a = np.where(m > 0, np.clip((a - .8) / .18, 0, 1), a)
    a[(m > 0) & (b > .33) & (b > .72 * r)] = 0      # what is left of the marks: light and grey, unlike skin or cloth
    n, l, st, _ = cv2.connectedComponentsWithStats((a > .4).astype(np.uint8))
    body = (l == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
    # close pinholes inside the body only
    inv = (1 - body).astype(np.uint8)
    n, l, st, _ = cv2.connectedComponentsWithStats(inv)
    for k in range(1, n):
        if st[k, 4] < 60: body[l == k] = 1; a[l == k] = 1
    a = a * cv2.dilate(body, np.ones((5, 5)))
    # background colour under the edge, then remove it from the semi-transparent pixels
    bgm = (cv2.dilate((a > .02).astype(np.uint8), np.ones((9, 9))) == 0).astype(np.float32)
    k = (81, 81)
    bg = cv2.GaussianBlur(f * bgm[..., None], k, 0) / (cv2.GaussianBlur(bgm, k, 0)[..., None] + 1e-4)
    c = (f - (1 - a[..., None]) * bg) / np.maximum(a[..., None], .15)
    c = np.clip(c, 0, 1)
    lim = np.maximum(c[..., 0], c[..., 2])
    c[..., 1] = np.minimum(c[..., 1], lim * .5 + .5 * (c[..., 0] + c[..., 2]) / 2 + .004)
    # push solid colour outwards so no edge fringe survives filtering
    s = (cv2.erode((a > .93).astype(np.uint8), np.ones((3, 3)))).astype(np.float32)
    e, w = c * s[..., None], s.copy()
    fill = np.zeros_like(c); have = np.zeros_like(s)
    for r_ in (3, 7, 15, 41):
        bw = cv2.GaussianBlur(w, (r_, r_), 0); bc = cv2.GaussianBlur(e, (r_, r_), 0)
        t = (have < .5) & (bw > .02)
        fill[t] = (bc / (bw[..., None] + 1e-6))[t]; have[t] = 1
    c = s[..., None] * c + (1 - s[..., None]) * (fill * have[..., None])
    a = np.clip((cv2.GaussianBlur(a, (0, 0), .9) - .22) / .66, 0, 1)
    return c, a

K = [key(f) for f in F]
cx = []
for c, a in K:
    ys, xs = np.nonzero(a > .5)
    cx.append(.5 * xs[ys < 170].mean() + .5 * xs[(ys > 300) & (ys < 420)].mean())
cs = gaussian_filter1d(np.array(cx), 3, mode='nearest')

def crop(i):
    c, a = K[i]
    M = np.float32([[UP, 0, UP * (W / 2 - cs[i])], [0, UP, 0]])
    im = np.dstack([c, a])
    return np.clip(cv2.warpAffine(im, M, (int(W * UP), int(CH * UP)), flags=cv2.INTER_CUBIC,
                          borderMode=cv2.BORDER_REPLICATE), 0, 1)
C = [crop(i) for i in range(N)]
dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
def gray(p): return ((p[..., :3].mean(2) * p[..., 3] + .5 * (1 - p[..., 3])) * 255).astype(np.uint8)
hh, ww = C[0].shape[:2]; gx, gy = np.meshgrid(np.arange(ww, dtype=np.float32), np.arange(hh, dtype=np.float32))
cache = {}
def flow(ka, kb, A, B):
    if (ka, kb) not in cache:
        cache[ka, kb] = (dis.calc(gray(A), gray(B), None), dis.calc(gray(B), gray(A), None))
    return cache[ka, kb]
def mix(A, B, t, fl):
    if t < 1e-3: return A
    if t > .999: return B
    f, g = fl
    wa = cv2.remap(A, gx - t * f[..., 0], gy - t * f[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    wb = cv2.remap(B, gx - (1 - t) * g[..., 0], gy - (1 - t) * g[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    # mix colour weighted by alpha
    aa = (1 - t) * wa[..., 3:] + t * wb[..., 3:]
    col = ((1 - t) * wa[..., :3] * (wa[..., 3:] + .01) + t * wb[..., :3] * (wb[..., 3:] + .01)) / (aa + .01)
    return np.dstack([col, aa])
def at(s):
    i = int(min(max(s, 0), N - 1)); j = min(i + 1, N - 1)
    return mix(C[i], C[j], s - i, flow(i, j, C[i], C[j]))
P, J0, J1 = 30, 32, 36          # one stride = 30 source frames; morph 32..36 -> 2..6
dist = float(np.mean([cs[i + P] - cs[i] for i in range(2, 7)]))
total = N - 1 + P; n60 = int(total * 60 / 24) + 1
xs = []
enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{ww*2}x{hh//2*2}', '-r', '60', '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-g', '30', '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out + '/walk.mp4'], stdin=subprocess.PIPE)
f_of = lambda s: float(np.interp(s, np.arange(N), cs))
for k in range(n60):
    s = k * 24 / 60
    if s < J0: p = at(s); x = f_of(s)
    elif s < J1:
        w = (s - J0) / (J1 - J0); w = w * w * (3 - 2 * w)
        A, B = at(s), at(s - P); p = mix(A, B, w, (dis.calc(gray(A), gray(B), None), dis.calc(gray(B), gray(A), None)))
        x = (1 - w) * f_of(s) + w * (f_of(s - P) + dist)
    else: p = at(s - P); x = f_of(s - P) + dist
    xs.append(x)
    a = np.repeat(p[..., 3:], 3, 2)
    fr = (np.clip(np.hstack([p[..., :3], a]), 0, 1) * 255 + .5).astype(np.uint8)[:hh // 2 * 2]
    enc.stdin.write(fr.tobytes())
enc.stdin.close(); enc.wait()
xs = gaussian_filter1d(np.array(xs), 7, mode='nearest')
json.dump({'fps': 60, 'w': W, 'h': CH, 'x': [round(float(v), 2) for v in xs]}, open(out + '/walk-path.json', 'w'))
v = np.diff(xs); print('frames', n60, 'dist', dist, 'x', xs[0], xs.max(), xs[-1], 'v', np.round(v[::12], 1))
