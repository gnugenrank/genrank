"""판정의 얼굴에서 새로 바르는 한 겹(public/layers/wet.webp)을 만듭니다. 크림이 덮는 자리만 남기고, 명암은 그대로 둔 채 겹친 자국의 장밋빛을 입힙니다.
  python scripts/photos/wet_coat.py
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

LAYERS = Path(__file__).resolve().parents[2] / 'public/layers'
ROSE = np.array([232, 164, 176]) / 226
load = lambda i: np.asarray(Image.open(LAYERS / f'face-{i}.webp').convert('RGBA')).astype(float)
bare, two = load(0), load(2)
light = two[..., :3].mean(-1)
# 맨 얼굴보다 밝아진 곳이 크림이 있는 자리입니다
cream = ((light - bare[..., :3].mean(-1) > 10) | (bare[..., 3] < 128)) & (two[..., 3] > 128)
area = Image.fromarray((cream * 255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(0.8))
out = np.dstack([np.clip(light[..., None] * ROSE, 0, 255), np.minimum(np.asarray(area), two[..., 3])])
Image.fromarray(out.astype('uint8')).save(LAYERS / 'wet.webp', quality=82, method=6)
