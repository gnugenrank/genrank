"""기본 얼굴(public/recommendBySkin/sample.png)의 회색 배경을 지워 첫 화면 타일에 올릴 그림을 만듭니다.
얼굴의 자리와 비율은 원본과 같아서, 원본에 맞춘 좌표(입술, 바르는 방향)를 그대로 씁니다.
  python scripts/photos/cut_face.py
"""
import cv2
import numpy as np
from PIL import Image

src = np.array(Image.open('public/recommendBySkin/sample.png').convert('RGB'))
h, w = src.shape[:2]
mask = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
mask[:, :60] = mask[:, -60:] = cv2.GC_BGD
mask[1130:, :] = cv2.GC_PR_FGD
cv2.ellipse(mask, (w // 2, 560), (440, 640), 0, 0, 360, cv2.GC_PR_FGD, -1)
cv2.ellipse(mask, (w // 2, 600), (330, 470), 0, 0, 360, cv2.GC_FGD, -1)
cv2.grabCut(src[:, :, ::-1].copy(), mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
hard = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(hard)
hard = (lab == 1 + st[1:, 4].argmax()).astype(np.uint8)
hard = cv2.morphologyEx(hard, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
# 머리카락 사이에 난 구멍을 메웁니다
n, lab, st, _ = cv2.connectedComponentsWithStats(1 - hard)
for i in range(1, n):
    if st[i, 4] < 4000:
        hard[lab == i] = 1
alpha = np.clip(cv2.GaussianBlur(hard.astype(np.float32), (0, 0), 2.2) * 1.8 - 0.8, 0, 1)
# 가장자리에 남은 배경색을 안쪽 색으로 바꿉니다
core = cv2.erode(hard, np.ones((9, 9), np.uint8))
fill = cv2.inpaint(src, ((core == 0) & (cv2.dilate(hard, np.ones((7, 7), np.uint8)) > 0)).astype(np.uint8), 5, cv2.INPAINT_TELEA)
rgb = np.where(core[..., None] > 0, src, fill)
Image.fromarray(np.dstack([rgb, (alpha * 255).astype(np.uint8)])).resize((1000, 1000), Image.LANCZOS).save('public/landing/face.webp', quality=88)
