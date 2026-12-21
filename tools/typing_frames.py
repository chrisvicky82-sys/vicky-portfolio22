"""Typing clip -> the 8 frames with the strongest key sparks, in order, on one sheet (2 x 4)."""
import cv2, numpy as np, sys
cap = cv2.VideoCapture(sys.argv[1]); F = []
while True:
    ok, f = cap.read()
    if not ok: break
    F.append(f)
def spark(f):
    r = f[330:600, 60:900].astype(np.int32); return ((r[..., 2] > 235) & (r[..., 1] > 190)).sum()
s = np.array([spark(f) for f in F], float); pick = []
for i in np.argsort(-s):
    if all(abs(i - j) >= 5 for j in pick): pick.append(int(i))
    if len(pick) == 8: break
pick.sort(); print('typing frames', pick, s[pick])
cv2.imwrite(sys.argv[2] + '/typing.jpg', np.vstack([np.hstack([F[a], F[b]]) for a, b in zip(pick[::2], pick[1::2])]), [cv2.IMWRITE_JPEG_QUALITY, 88])
